"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { accesContrat, estSolrem } from "@/lib/auth/roles";
import { ajouterHistoriqueSituation, creerLignes, creerSituation, enregistrerAvis, enregistrerDecision, lireContrat, type DonneesContrat } from "@/lib/airtable/contrat";
import { creerReporting, enregistrerReponse, lireFaitsReporting, lireReportings, marquerRemplace } from "@/lib/airtable/reporting";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { prevenirContrat } from "@/lib/envoi-alertes";
import { controlerPdf } from "@/lib/depot-rapport";
import { maintenantParis } from "@/lib/passages-regles";
import { ajouterHistorique, controlerAvis, controlerDecision, controlerDepot, etape, lireLignesDepot, nomSituation, type Situation } from "@/lib/contrat";
import {
  bilanControles,
  construireContenu,
  controlerRegeneration,
  controlerReponse,
  controlerReporting,
  libelleReporting,
  lignesAnterieures,
  lignesPourReporting,
  periodeReporting,
  versionCourante,
  type Reporting,
} from "@/lib/reporting";
import { dateLongue } from "@/lib/format";

export type EtatContrat = { statut: "repos" | "ok" | "erreur"; message?: string; erreurs?: string[]; valeurs?: Record<string, string>; envoi?: number };

const sansPoint = (t: string) => t.trim().replace(/[.\s]+$/, "");
const euros = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
const signature = (u: Utilisateur, role: string) => `${u.nom} (${role})`;
const solrem = (x: Utilisateur) => x.role === "prestataire" && estSolrem(x.organisation);

async function prevenir(...args: Parameters<typeof prevenirContrat> extends [unknown, ...infer R] ? R : never): ReturnType<typeof prevenirContrat> {
  try {
    return await prevenirContrat(await listerUtilisateurs(), ...args);
  } catch (e) {
    console.error("[contrat] comptes illisibles pour la notification :", e instanceof Error ? e.message : "erreur inconnue");
    return { texte: "La notification par e-mail n'a pas pu être préparée.", code: "echec" };
  }
}

/**
 * Produit une version du reporting de la période (décision du 17/12/2026) : faits relus dans Airtable,
 * contenu figé et contrôles de cohérence, version précédente marquée « Remplacé » (jamais réécrite).
 */
async function produireReporting(d: DonneesContrat, s: Situation, courante: Reporting | null, version: number, aujourdhui: string, ligneHistorique: string): Promise<Reporting["controles"]> {
  const faits = await lireFaitsReporting(d.postes);
  const contenu = construireContenu({
    periode: periodeReporting(s, d.situations),
    situation: { nom: s.nom, date: s.date, montantHT: s.montantHT },
    lignes: lignesPourReporting(s.id, d.lignes, d.postes),
    faits,
    jalons: d.jalons,
    engagements: d.engagements,
    postes: d.postes,
  });
  const controles = controlerReporting(contenu, d.postes, lignesAnterieures(s.id, d.situations, d.lignes, d.postes));
  await creerReporting({
    libelle: libelleReporting(s.nom, version),
    situationId: s.id,
    version,
    contenu,
    controles,
    aujourdhui,
    historique: ligneHistorique,
  });
  if (courante && courante.statut !== "Remplacé") {
    await marquerRemplace(courante.id, ajouterHistorique(courante.historique, aujourdhui, "application", `Remplacé par la version ${version}.`));
  }
  return controles;
}

const resumeControles = (cs: Reporting["controles"]) => {
  const b = bilanControles(cs);
  return b.ecarts + b.aVerifier === 0 ? "aucun écart relevé par les contrôles automatiques" : `${b.ecarts} écart(s) et ${b.aVerifier} point(s) à vérifier relevés par les contrôles automatiques`;
};

/** Dépôt de la situation du mois par SOLREM : PDF, lignes par poste, puis reporting de la période généré et soumis à SOLREM. */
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
  const l = lireLignesDepot(valeurs, donnees.postes);
  erreurs.push(...l.erreurs);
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
  const auteur = signature(u, u.organisation || u.role);
  let res;
  try {
    res = await creerSituation(d, pdf, u.id, aujourdhui, ajouterHistorique("", aujourdhui, auteur, `Dépôt : ${nom}, ${euros(d.montantHT)} HT, ${l.lignes.length} ligne(s).`));
    console.info("[contrat] situation déposée");
  } catch (e) {
    console.error("[contrat] dépôt impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return echec(["Enregistrement impossible pour le moment. Vérifiez la liste des situations avant de réessayer."]);
  }

  // Lignes puis reporting : un échec ici n'annule pas le dépôt ; l'administratrice peut générer le reporting.
  const suites: string[] = [];
  let reportingOk = false;
  try {
    await creerLignes(res.id, d.date, l.lignes);
    const relu = await lireContrat();
    const s = relu.situations.find((x) => x.id === res.id);
    if (!s) throw new Error("situation introuvable après création");
    const controles = await produireReporting(relu, s, null, 1, aujourdhui, ajouterHistorique("", aujourdhui, "application", "Version 1 générée au dépôt de la situation et soumise à SOLREM."));
    reportingOk = true;
    suites.push(`Reporting de la période généré (${resumeControles(controles)}) : confirmez-le ou demandez une correction depuis la ligne de la situation.`);
    console.info("[contrat] reporting généré");
  } catch (e) {
    console.error("[contrat] lignes ou reporting non enregistrés :", e instanceof Error ? e.message : "erreur inconnue");
    suites.push("Le reporting de la période n'a pas pu être généré : l'administratrice le générera depuis l'onglet Contrat.");
  }
  const prevenu = await prevenir((x) => x.role === "admin", "l'administratrice", "Situation déposée",
    `${nom} (${euros(d.montantHT)} HT, datée du ${dateLongue(d.date)}) déposée par ${u.nom}. ${reportingOk ? "Le reporting de la période est soumis à la confirmation de SOLREM ; votre avis suivra." : "Le reporting de la période n'a pas pu être généré : générez-le depuis l'onglet Contrat."}`);
  refresh();
  return {
    statut: "ok",
    message: [`${nom} déposée.`, ...suites, res.pdfJoint ? "" : "Le PDF n'a pas pu être joint : transmettez-le à l'administratrice.", prevenu.texte].filter(Boolean).join(" "),
    envoi,
  };
}

/** Réponse de SOLREM au reporting : confirmation, ou demande de correction motivée (une demande par ligne). */
export async function repondreReporting(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "deposer_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de répondre au reporting.", envoi };
  const id = String(formData.get("id") ?? "");
  const valeurs = { reponse: String(formData.get("reponse") ?? ""), corrections: String(formData.get("corrections") ?? "").slice(0, 4000) };
  let retour: URLSearchParams;
  try {
    const [d, reportings] = await Promise.all([lireContrat(), lireReportings()]);
    const s = d.situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const courante = versionCourante(reportings, s.id);
    if (etape(s, courante?.statut ?? null) === "decidee") return { statut: "erreur", message: "La situation est décidée : le reporting ne se modifie plus.", envoi };
    const r = controlerReponse(courante, valeurs.reponse, valeurs.corrections);
    if (!r.ok || !courante) return { statut: "erreur", message: r.ok ? "Aucun reporting à confirmer." : r.erreur, valeurs, envoi };
    const aujourdhui = maintenantParis().date;
    const auteur = signature(u, u.organisation || "SOLREM");
    const texteLigne = r.confirme ? `Version ${courante.version} confirmée.` : `Correction de la version ${courante.version} demandée : ${r.demandes.map(sansPoint).join(" ; ")}.`;
    await enregistrerReponse(courante.id, r.confirme, r.demandes.join("\n"), u.id, aujourdhui, ajouterHistorique(courante.historique, aujourdhui, auteur, texteLigne));
    await ajouterHistoriqueSituation(s.id, ajouterHistorique(s.historique, aujourdhui, auteur, `Reporting : ${texteLigne.charAt(0).toLowerCase()}${texteLigne.slice(1)}`));
    console.info("[contrat] réponse au reporting enregistrée");
    const prevenu = await prevenir((x) => x.role === "admin", "l'administratrice", r.confirme ? "Reporting confirmé : avis attendu" : "Reporting : correction demandée",
      r.confirme
        ? `${s.nom} : SOLREM a confirmé le reporting de la période (version ${courante.version}). Contrôles de cohérence : ${resumeControles(courante.controles)}. Votre avis est attendu.`
        : `${s.nom} : SOLREM demande une correction du reporting (version ${courante.version}) :\n- ${r.demandes.join("\n- ")}\nCorrigez les données puis générez une nouvelle version.`);
    retour = new URLSearchParams({ ok: r.confirme ? "confirme" : "correction", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] réponse au reporting impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs, envoi };
  }
  redirect(`/contrat?${retour}`);
}

/** Nouvelle version du reporting par l'administratrice (après correction des données), soumise de nouveau à SOLREM. */
export async function regenererReporting(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "aviser_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de générer le reporting.", envoi };
  const id = String(formData.get("id") ?? "");
  const motif = String(formData.get("motif") ?? "").slice(0, 2000);
  let retour: URLSearchParams;
  try {
    const [d, reportings] = await Promise.all([lireContrat(), lireReportings()]);
    const s = d.situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const courante = versionCourante(reportings, s.id);
    const e = etape(s, courante?.statut ?? null);
    if (e === "decision_attendue" || e === "decidee") return { statut: "erreur", message: "L'avis est donné ou la situation décidée : le reporting ne se régénère plus.", valeurs: { motif }, envoi };
    const r = controlerRegeneration(courante, motif);
    if (!r.ok) return { statut: "erreur", message: r.erreur, valeurs: { motif }, envoi };
    const aujourdhui = maintenantParis().date;
    const auteur = signature(u, "administratrice");
    const texteLigne = `Version ${r.version} générée et soumise à SOLREM${motif.trim() ? ` : ${sansPoint(motif)}` : ""}.`;
    const controles = await produireReporting(d, s, courante, r.version, aujourdhui, ajouterHistorique("", aujourdhui, auteur, texteLigne));
    await ajouterHistoriqueSituation(s.id, ajouterHistorique(s.historique, aujourdhui, auteur, `Reporting : ${texteLigne.charAt(0).toLowerCase()}${texteLigne.slice(1)}`));
    console.info("[contrat] nouvelle version du reporting");
    const prevenu = await prevenir(solrem, "SOLREM", "Reporting à confirmer",
      `${s.nom} : version ${r.version} du reporting de la période${motif.trim() ? ` (« ${motif.trim()} »)` : ""}. Contrôles : ${resumeControles(controles)}. Merci de la confirmer ou de demander une correction.`);
    retour = new URLSearchParams({ ok: "reporting", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] génération du reporting impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Génération impossible pour le moment. Réessayez dans quelques minutes.", valeurs: { motif }, envoi };
  }
  redirect(`/contrat?${retour}`);
}

/** Avis de l'administratrice sur une situation, après confirmation du reporting par SOLREM (une seule fois). */
export async function donnerAvis(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "aviser_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de donner un avis.", envoi };
  const id = String(formData.get("id") ?? "");
  const commentaire = String(formData.get("commentaire") ?? "").slice(0, 2000);
  const valeurs = { avis: String(formData.get("avis") ?? ""), commentaire };
  let retour: URLSearchParams;
  try {
    const [d, reportings] = await Promise.all([lireContrat(), lireReportings()]);
    const s = d.situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const courante = versionCourante(reportings, s.id);
    const r = controlerAvis(s, courante?.statut ?? null, valeurs.avis, commentaire);
    if (!r.ok) return { statut: "erreur", message: r.erreur, valeurs, envoi };
    const aujourdhui = maintenantParis().date;
    await enregistrerAvis(s.id, r.avis, commentaire, aujourdhui,
      ajouterHistorique(s.historique, aujourdhui, signature(u, "administratrice"), `Avis ${r.avis.toLowerCase()}${commentaire.trim() ? ` : ${sansPoint(commentaire)}` : ""} (reporting version ${courante?.version ?? "?"}).`));
    console.info("[contrat] avis enregistré");
    const prevenu = await prevenir((x) => x.role === "pilotage", "le pilotage PENA", "Situation : décision attendue",
      `${s.nom} : avis ${r.avis.toLowerCase()} de l'administratrice${commentaire.trim() ? ` (« ${commentaire.trim()} »)` : ""}. La situation et le reporting de la période confirmé par SOLREM sont joints dans l'onglet Contrat. Votre décision (facture éditable ou non) est attendue.`);
    retour = new URLSearchParams({ ok: "avis", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] avis impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs, envoi };
  }
  // La ligne change d'étape et sa fenêtre disparaît : confirmation affichée en haut de l'onglet.
  redirect(`/contrat?${retour}`);
}

/** Décision finale du pilotage PENA (payeur) : à toute étape avant décision, mention si l'avis ou la confirmation manque. */
export async function deciderSituation(_p: EtatContrat, formData: FormData): Promise<EtatContrat> {
  const envoi = Date.now();
  const u = await getCurrentUser();
  if (!u || !accesContrat(u, "decider_situation")) return { statut: "erreur", message: "Vous n'avez pas le droit de décider du bon à payer.", envoi };
  const id = String(formData.get("id") ?? "");
  const motif = String(formData.get("motif") ?? "").slice(0, 2000);
  const valeurs = { decision: String(formData.get("decision") ?? ""), motif };
  let retour: URLSearchParams;
  try {
    const [d, reportings] = await Promise.all([lireContrat(), lireReportings()]);
    const s = d.situations.find((x) => x.id === id);
    if (!s) return { statut: "erreur", message: "Situation introuvable.", envoi };
    const courante = versionCourante(reportings, s.id);
    const r = controlerDecision(s, courante?.statut ?? null, valeurs.decision, motif);
    if (!r.ok) return { statut: "erreur", message: r.erreur, valeurs, envoi };
    const aujourdhui = maintenantParis().date;
    const mentions = r.mentions.length > 0 ? ` (${r.mentions.join(" ; ")})` : "";
    await enregistrerDecision(s.id, r.decision, motif, u.id, aujourdhui,
      ajouterHistorique(s.historique, aujourdhui, signature(u, "pilotage PENA"), `Décision : ${r.decision.toLowerCase()}${mentions}${motif.trim() ? ` : ${sansPoint(motif)}` : ""}.`));
    console.info("[contrat] décision enregistrée");
    const prevenu = await prevenir((x) => x.role === "admin" || solrem(x), "SOLREM et l'administratrice", `Situation ${r.decision.toLowerCase()}`,
      `${s.nom} : ${r.decision.toLowerCase()} par le pilotage PENA${mentions}${motif.trim() ? ` (motif : « ${motif.trim()} »)` : ""}.${r.decision === "Refusé" ? "" : " La facture peut être éditée."}`);
    retour = new URLSearchParams({ ok: "decision", courriel: prevenu.code });
  } catch (e) {
    console.error("[contrat] décision impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs, envoi };
  }
  redirect(`/contrat?${retour}`);
}
