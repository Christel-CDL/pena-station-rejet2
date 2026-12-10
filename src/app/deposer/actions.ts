"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { enregistrerDepot, type LigneDepot } from "@/lib/airtable/depot";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { prevenirParEmail } from "@/lib/envoi-alertes";
import { controlerEntete, controlerPdf, doublons, lireValeur, nomPrelevement, type EnteteDepot } from "@/lib/depot-rapport";
import { lireNombre } from "@/lib/saisie-regles";
import { maintenantParis } from "@/lib/passages-regles";
import { dateLongue } from "@/lib/format";
import { lignesDuPdf } from "@/lib/lecture-pdf";
import { lireRapport, preremplir, type Preremplissage } from "@/lib/lecture-rapport";

export type EtatDepot = {
  statut: "repos" | "ok" | "erreur";
  message?: string;
  erreurs?: string[];
  valeurs?: Record<string, string>; // saisie renvoyée en cas d'erreur (le PDF est à joindre de nouveau)
  envoi?: number;
};

/**
 * Dépôt d'un rapport du laboratoire (PDF + valeurs lues sur le rapport). Droit revérifié ici ;
 * doublons contrôlés sur les prélèvements relus dans Airtable. Le prélèvement est créé « à valider » :
 * il n'entre dans les tableaux de bord qu'après validation par l'administratrice (onglet Validation).
 */
export async function deposerRapport(_prec: EtatDepot, formData: FormData): Promise<EtatDepot> {
  const envoi = Date.now();
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "deposer_rapport")) {
    return { statut: "erreur", erreurs: ["Vous n'avez pas le droit de déposer un rapport."], envoi };
  }
  const valeurs: Record<string, string> = {};
  for (const [cle, v] of formData.entries()) if (typeof v === "string") valeurs[cle] = v;
  const champ = (cle: string) => (valeurs[cle] ?? "").trim();
  const echec = (erreurs: string[]): EtatDepot => ({ statut: "erreur", erreurs, valeurs, envoi });

  const entete: EnteteDepot = {
    date: champ("date"),
    point: champ("point"),
    type: champ("type"),
    cadre: champ("cadre"),
    laboratoire: champ("laboratoire"),
    numeroRapport: champ("numeroRapport"),
  };
  const aujourdhui = maintenantParis().date;
  const erreurs = controlerEntete(entete, aujourdhui);

  const volume = lireNombre(champ("volume24h"));
  const debit = lireNombre(champ("debitM3h"));
  if (Number.isNaN(volume) || (volume !== null && volume < 0)) erreurs.push("Volume 24 h illisible.");
  if (Number.isNaN(debit) || (debit !== null && debit < 0)) erreurs.push("Débit illisible.");

  const fichier = formData.get("pdf");
  let pdf: { nom: string; contenu: Uint8Array } | null = null;
  if (!(fichier instanceof File)) erreurs.push("Joignez le rapport du laboratoire au format PDF.");
  else {
    const contenu = new Uint8Array(await fichier.arrayBuffer());
    const e = controlerPdf(fichier.name, fichier.size, contenu);
    if (e) erreurs.push(e);
    else pdf = { nom: fichier.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120), contenu };
  }

  let d;
  try {
    d = await lireMesures();
  } catch (e) {
    console.error("[depot] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return echec(["Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes."]);
  }

  const lignes: LigneDepot[] = [];
  for (const p of d.parametres) {
    const saisie = champ(`v_${p.id}`);
    if (!saisie) continue;
    const lue = lireValeur(saisie, champ(`u_${p.id}`) || p.unite, p.unite);
    if (typeof lue === "string") erreurs.push(`${p.nom} : ${lue}.`);
    else if (lue) lignes.push({ parametreId: p.id, symbole: p.symbole, lue });
  }
  if (lignes.length === 0) erreurs.push("Aucune valeur saisie : reportez au moins un résultat du rapport.");
  if (erreurs.length > 0 || !pdf) return echec(erreurs);

  const existants = d.prelevements.filter((p) => p.rejet === "Rejet 2");
  const deja = doublons(existants, entete);
  if (deja.length > 0) return echec([...deja, "Dépôt refusé pour éviter un doublon. Si le rapport remplace une version précédente (v2), prévenez l'administratrice."]);

  let resultat;
  try {
    resultat = await enregistrerDepot({ ...entete, volume24h: volume, debitM3h: debit, observations: champ("observations") }, lignes, pdf, utilisateur.id, aujourdhui);
    console.info(`[depot] rapport déposé (${lignes.length} résultats)`);
  } catch (e) {
    console.error("[depot] enregistrement impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return echec(["Enregistrement impossible pour le moment. Vérifiez dans l'onglet Validation qu'aucun dépôt partiel n'a été créé avant de réessayer."]);
  }

  let prevenu: string | null = null;
  try {
    prevenu = await prevenirParEmail(
      [{
        code: "depot",
        titre: "Nouveau rapport d'analyse à valider",
        detail: `${nomPrelevement(entete, debit)} : prélèvement du ${dateLongue(entete.date)}, ${entete.point}, rapport n° ${entete.numeroRapport} (${lignes.length} résultats), déposé par ${utilisateur.nom}.`,
      }],
      await listerUtilisateurs(),
      "/validation",
    );
  } catch (e) {
    console.error("[depot] comptes illisibles pour la notification :", e instanceof Error ? e.message : "erreur inconnue");
  }
  refresh();
  return {
    statut: "ok",
    message: [
      `Rapport déposé : ${lignes.length} ${lignes.length > 1 ? "résultats enregistrés" : "résultat enregistré"}, en attente de validation par l'administratrice.`,
      resultat.pdfJoint ? "" : "Le PDF n'a pas pu être joint : transmettez-le à l'administratrice.",
      prevenu ?? "",
    ].filter(Boolean).join(" "),
    envoi,
  };
}

export type EchantillonLu = Preremplissage & { deja: string[] };
export type ResultatLecture =
  | { statut: "ok"; laboratoire: string; numeroRapport: string; echantillons: EchantillonLu[]; nonRepris: string[]; avertissements: string[] }
  | { statut: "erreur"; message: string };

/**
 * Lecture automatique du PDF choisi (demande du 10/12/2026) : propose les champs du formulaire, échantillon par
 * échantillon, sans rien enregistrer. Droit revérifié ici. Les rapports Eurofins et LPL sont des PDF texte : pas d'OCR.
 */
export async function lireRapportPdf(formData: FormData): Promise<ResultatLecture> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "deposer_rapport")) return { statut: "erreur", message: "Vous n'avez pas le droit de déposer un rapport." };
  const fichier = formData.get("pdf");
  if (!(fichier instanceof File)) return { statut: "erreur", message: "Choisissez le rapport PDF du laboratoire." };
  const contenu = new Uint8Array(await fichier.arrayBuffer());
  const e = controlerPdf(fichier.name, fichier.size, contenu);
  if (e) return { statut: "erreur", message: e };

  let lignes: string[];
  try {
    lignes = await lignesDuPdf(contenu);
  } catch (err) {
    console.error("[depot] lecture du PDF impossible :", err instanceof Error ? err.name : "erreur inconnue");
    return { statut: "erreur", message: "Le PDF n'a pas pu être lu automatiquement : remplissez le formulaire à partir du rapport." };
  }
  const lecture = lireRapport(lignes);
  if (!lecture) {
    return {
      statut: "erreur",
      message: lignes.length < 5
        ? "Ce PDF ne contient pas de texte lisible (document scanné ?) : remplissez le formulaire à partir du rapport."
        : "Rapport non reconnu : la lecture automatique couvre les rapports Eurofins et LPL. Remplissez le formulaire à partir du rapport.",
    };
  }
  if (lecture.echantillons.length === 0) {
    return { statut: "erreur", message: "Aucun résultat n'a pu être lu dans ce rapport : remplissez le formulaire à partir du rapport." };
  }

  let d;
  try {
    d = await lireMesures();
  } catch (err) {
    console.error("[depot] lecture Airtable impossible :", err instanceof Error ? err.message : "erreur inconnue");
    return { statut: "erreur", message: "Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes." };
  }
  const existants = d.prelevements.filter((p) => p.rejet === "Rejet 2");
  const echantillons = preremplir(lecture, d.parametres).map((p) => ({
    ...p,
    deja: doublons(existants, {
      date: p.champs.date ?? "",
      point: p.champs.point ?? "",
      type: p.champs.type ?? "",
      cadre: p.champs.cadre ?? "",
      laboratoire: p.champs.laboratoire ?? "",
      numeroRapport: p.champs.numeroRapport ?? "",
    }),
  }));
  console.info(`[depot] rapport lu automatiquement (${echantillons.length} échantillon(s))`);
  return { statut: "ok", laboratoire: lecture.laboratoire, numeroRapport: lecture.numeroRapport, echantillons, nonRepris: lecture.nonRepris, avertissements: lecture.avertissements };
}
