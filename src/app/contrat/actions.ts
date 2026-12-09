"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { accesContrat, estSolrem } from "@/lib/auth/roles";
import { creerSituation, enregistrerAvis, enregistrerDecision, lireContrat } from "@/lib/airtable/contrat";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { prevenirContrat } from "@/lib/envoi-alertes";
import { controlerPdf } from "@/lib/depot-rapport";
import { maintenantParis } from "@/lib/passages-regles";
import { ajouterHistorique, controlerAvis, controlerDecision, controlerDepot, nomSituation } from "@/lib/contrat";
import { dateLongue } from "@/lib/format";

export type EtatContrat = { statut: "repos" | "ok" | "erreur"; message?: string; erreurs?: string[]; valeurs?: Record<string, string>; envoi?: number };

const sansPoint = (t: string) => t.trim().replace(/[.\s]+$/, "");
const euros = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

async function prevenir(...args: Parameters<typeof prevenirContrat> extends [unknown, ...infer R] ? R : never): ReturnType<typeof prevenirContrat> {
  try {
    return await prevenirContrat(await listerUtilisateurs(), ...args);
  } catch (e) {
    console.error("[contrat] comptes illisibles pour la notification :", e instanceof Error ? e.message : "erreur inconnue");
    return { texte: "La notification par e-mail n'a pas pu être préparée.", code: "echec" };
  }
}

/** Dépôt de la situation du mois par SOLREM (ou l'administratrice). Droits et doublons revérifiés ici. */
export async function deposerSituation(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "deposer_situation")) return { statut: "erreur", erreurs: ["Vous n'avez pas le droit de déposer une situation."], envoi };
  const valeurs: Record<string, string> = {};
  for (const [cle, v] of formData.entries()) if (typeof v === "string") valeurs[cle] = v;
  const champ = (c: string) => (valeurs[c] ?? "").trim();
  const echec = (erreurs: string[]): EtatContrat => ({ statut: "erreur", erreurs, valeurs, envoi });

  const aujourdhui = maintenantParis().date;
  let donnees;
  try {
    donnees = await lireContrat();
  } catch (e) {
    console.error("[contrat] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return echec(["Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes."]);
  }
  const r = controlerDepot({ numero: champ("numero"), date: champ("date"), montantHT: champ("montantHT"), observations: champ("observations") }, donnees.situations, aujourdhui);
  const erreurs = r.ok ? [] : [...r.erreurs];
  const fichier = formData.get("pdf");
  let pdf: { nom: string; contenu: Uint8Array } | null = null;
  if (!(fichier instanceof File)) erreurs.push("Joignez la situation au format PDF.");
  else {
    const contenu = new Uint8Array(await fichier.arrayBuffer());
    const e = controlerPdf(fichier.name, fichier.size, contenu);
    if (e) erreurs.push(e.startsWith("Joignez") ? "Joignez la situation au format PDF." : e);
    else pdf = { nom: fichier.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120), contenu };
  }
  if (!r.ok || erreurs.length > 0 || !pdf) return echec(erreurs);

  const d = r.valeur;
  const nom = nomSituation(d.numero, d.date);
  let res;
  try {
    res = await creerSituation(d, pdf, u.id, aujourdhui, ajouterHistorique("", aujourdhui, `${u.nom} (${u.organisation || u.role})`, `Dépôt : ${nom}, ${euros(d.montantHT)} HT.`));
    console.info("[contrat] situation déposée");
  } catch (e) {
    console.error("[contrat] dépôt impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return echec(["Enregistrement impossible pour le moment. Vérifiez la liste des situations avant de réessayer."]);
  }
  const prevenu = await prevenir((x) => x.role === "admin", "l'administratrice", "Situation à examiner",
    `${nom} (${euros(d.montantHT)} HT, datée du ${dateLongue(d.date)}) déposée par ${u.nom}. Votre avis est attendu avant la décision du pilotage PENA.`);
  refresh();
  return {
    statut: "ok",
    message: [`${nom} déposée : en attente de l'avis de l'administratrice, puis de la décision du pilotage PENA.`, res.pdfJoint ? "" : "Le PDF n'a pas pu être joint : transmettez-le à l'administratrice.", prevenu.texte].filter(Boolean).join(" "),
    envoi,
  };
}

/** Avis de l'administratrice sur une situation (une seule fois, motif si réservé ou défavorable). */
export async function donnerAvis(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "aviser_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de donner un avis.", envoi };
  const id = String(formData.get("id") ?? "");
  const commentaire = String(formData.get("commentaire") ?? "").slice(0, 2000);
  const valeurs = { avis: String(formData.get("avis") ?? ""), commentaire };
  let retour: URLSearchParams;
  try {
    const s = (await lireContrat()).situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const r = controlerAvis(s, valeurs.avis, commentaire);
    if (!r.ok) return { statut: "erreur", message: r.erreur, valeurs, envoi };
    const aujourdhui = maintenantParis().date;
    await enregistrerAvis(s.id, r.avis, commentaire, aujourdhui,
      ajouterHistorique(s.historique, aujourdhui, `${u.nom} (administratrice)`, `Avis ${r.avis.toLowerCase()}${commentaire.trim() ? ` : ${sansPoint(commentaire)}` : ""}.`));
    console.info("[contrat] avis enregistré");
    const prevenu = await prevenir((x) => x.role === "pilotage", "le pilotage PENA", "Situation : décision attendue",
      `${s.nom} : avis ${r.avis.toLowerCase()} de l'administratrice${commentaire.trim() ? ` (« ${commentaire.trim()} »)` : ""}. Votre décision (bon à payer) est attendue.`);
    retour = new URLSearchParams({ ok: "avis", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] avis impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs, envoi };
  }
  // La ligne change d'étape et sa fenêtre disparaît : confirmation affichée en haut de l'onglet.
  redirect(`/contrat?${retour}`);
}

/** Décision finale du pilotage PENA (payeur), après l'avis ; motif obligatoire sauf validation simple. */
export async function deciderSituation(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "decider_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de décider du bon à payer.", envoi };
  const id = String(formData.get("id") ?? "");
  const motif = String(formData.get("motif") ?? "").slice(0, 2000);
  const valeurs = { decision: String(formData.get("decision") ?? ""), motif };
  let retour: URLSearchParams;
  try {
    const s = (await lireContrat()).situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const r = controlerDecision(s, valeurs.decision, motif);
    if (!r.ok) return { statut: "erreur", message: r.erreur, valeurs, envoi };
    const aujourdhui = maintenantParis().date;
    await enregistrerDecision(s.id, r.decision, motif, u.id, aujourdhui,
      ajouterHistorique(s.historique, aujourdhui, `${u.nom} (pilotage PENA)`, `Décision : ${r.decision.toLowerCase()}${motif.trim() ? ` : ${sansPoint(motif)}` : ""}.`));
    console.info("[contrat] décision enregistrée");
    const prevenu = await prevenir((x) => x.role === "admin" || (x.role === "prestataire" && estSolrem(x.organisation)), "SOLREM et l'administratrice", `Situation ${r.decision.toLowerCase()}`,
      `${s.nom} : ${r.decision.toLowerCase()} par le pilotage PENA${motif.trim() ? ` (motif : « ${motif.trim()} »)` : ""}.`);
    retour = new URLSearchParams({ ok: "decision", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] décision impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs, envoi };
  }
  redirect(`/contrat?${retour}`);
}
