// Dépôt d'un rapport d'analyse dans l'application (PASSATION § 5 bis, décision du 09/12/2026) :
// le PDF du laboratoire est joint, les valeurs sont saisies depuis le rapport (saisie assistée),
// le prélèvement est créé « à valider ». Module pur, testé : lecture des valeurs, doublons, contrôles.
import type { Parametre, Prelevement } from "@/lib/airtable/mesures-regles";
import { dateLongue } from "@/lib/format";

export const POINTS_DEPOT = [
  "Sortie décanteur (avant unité de finition)",
  // Entrée du décanteur = eaux brutes prélevées par SOLREM (décision de Christel, 09/12/2026) : un seul point.
  "Bassin (eaux brutes)",
  "Entrée unité",
  "Après filtre à sable",
  "Sortie résine (eaux traitées)",
  "Regard du rejet",
] as const;
export const TYPES_DEPOT = ["Moyen 24 h", "Ponctuel"] as const;
export const CADRES_DEPOT = ["Autosurveillance arrêté préfectoral", "Suivi des performances SOLREM", "Contrôle externe", "Études eaux et boues"] as const;
export const UNITES_SAISIE = ["mg/L", "µg/L"] as const;
export type UniteSaisie = (typeof UNITES_SAISIE)[number];

export const TAILLE_MAX_PDF = 5 * 1024 * 1024; // limite du téléversement Airtable (5 Mo)

export type ValeurLue = {
  valeur: number | null; // dans l'unité du paramètre ; null si < LQ
  inferieurLQ: boolean;
  lq: number | null; // dans l'unité du paramètre
  rapportee: string; // texte tel que lu sur le rapport, avec son unité
};

/** Unité proposée par défaut : les laboratoires rendent les métaux en µg/L. */
export function uniteParDefaut(p: Pick<Parametre, "famille" | "unite">): string {
  if (p.unite !== "mg/L") return p.unite;
  return p.famille === "Métaux" ? "µg/L" : "mg/L";
}

/**
 * Lit une valeur saisie depuis le rapport : « 0,75 », « 1 625 », « <5 », « < 0,005 », « ▲ # 7,1 » (réserves Eurofins :
 * ▲ accréditation retirée, # délai d'analyse dépassé, conservées dans la valeur rapportée ; « * » accrédité, ignoré).
 * Une valeur < LQ reste « < LQ » (jamais 0). Conversion µg/L → mg/L si le paramètre est suivi en mg/L.
 * Renvoie null si la case est vide, une chaîne d'erreur si le texte n'est pas lisible.
 */
export function lireValeur(saisie: string, uniteSaisie: string, uniteParametre: string): ValeurLue | null | string {
  const saisieNette = saisie.trim();
  if (!saisieNette) return null;
  const marques = saisieNette.match(/^[▲#*\s]+/)?.[0] ?? "";
  const reserves = [marques.includes("▲") ? "▲" : "", marques.includes("#") ? "#" : ""].filter(Boolean).join(" ");
  const brut = saisieNette.slice(marques.length).trim();
  if (!brut) return `valeur illisible « ${saisieNette} »`;
  const inferieur = /^[<＜]/.test(brut);
  const nombreTexte = brut.replace(/^[<＜]\s*/, "").replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(nombreTexte)) return `valeur illisible « ${brut} »`;
  const n = Number(nombreTexte);
  if (inferieur && n === 0) return "une limite de quantification ne peut pas valoir 0";
  const facteur = uniteParametre === "mg/L" && uniteSaisie === "µg/L" ? 1 / 1000 : 1;
  if (uniteParametre !== "mg/L" && uniteSaisie !== uniteParametre && UNITES_SAISIE.includes(uniteSaisie as UniteSaisie)) {
    return `unité ${uniteSaisie} incompatible avec ${uniteParametre}`;
  }
  const converti = Number((n * facteur).toPrecision(12));
  const uniteAffichee = uniteParametre === "mg/L" ? uniteSaisie : uniteParametre;
  return {
    valeur: inferieur ? null : converti,
    inferieurLQ: inferieur,
    lq: inferieur ? converti : null,
    rapportee: `${reserves ? `${reserves} ` : ""}${inferieur ? "<" : ""}${brut.replace(/^[<＜]\s*/, "")} ${uniteAffichee}`.trim(),
  };
}

export type EnteteDepot = {
  date: string;
  point: string;
  type: string;
  cadre: string;
  laboratoire: string;
  numeroRapport: string;
};

const normaliser = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");

/**
 * Doublons : même n° de rapport (ou de dossier) laboratoire au même point, ou même date + point + laboratoire.
 * Un rapport Eurofins couvre eaux traitées et eaux brutes sous un seul n° de dossier : un prélèvement par point.
 * Tout le rejet 2 est comparé, validé ou non. Renvoie les messages (vide = pas de doublon).
 */
export function doublons(existants: Prelevement[], e: EnteteDepot): string[] {
  const messages: string[] = [];
  const numero = normaliser(e.numeroRapport);
  for (const p of existants) {
    if (numero && normaliser(p.numeroRapport) === numero && p.point === e.point) {
      messages.push(`Le rapport n° ${e.numeroRapport.trim()} est déjà enregistré pour ce point (prélèvement du ${dateLongue(p.date)}, ${p.point}).`);
    } else if (p.date === e.date && p.point === e.point && normaliser(p.laboratoire) === normaliser(e.laboratoire)) {
      messages.push(`Un prélèvement ${p.laboratoire} du ${dateLongue(p.date)} au point « ${p.point} » existe déjà${p.numeroRapport ? ` (n° ${p.numeroRapport})` : ""}.`);
    }
  }
  return messages;
}

/** Contrôles de l'en-tête du dépôt. Renvoie les erreurs (vide = valide). */
export function controlerEntete(e: EnteteDepot, aujourdhui: string): string[] {
  const erreurs: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) erreurs.push("Date de prélèvement manquante.");
  else if (e.date > aujourdhui) erreurs.push("La date de prélèvement ne peut pas être dans le futur.");
  if (!(POINTS_DEPOT as readonly string[]).includes(e.point)) erreurs.push("Point de prélèvement à choisir dans la liste.");
  if (!(TYPES_DEPOT as readonly string[]).includes(e.type)) erreurs.push("Type de prélèvement à choisir dans la liste.");
  if (!(CADRES_DEPOT as readonly string[]).includes(e.cadre)) erreurs.push("Cadre à choisir dans la liste.");
  if (!e.laboratoire.trim()) erreurs.push("Laboratoire manquant.");
  if (!e.numeroRapport.trim()) erreurs.push("N° de rapport ou de dossier du laboratoire manquant (il sert à détecter les doublons).");
  return erreurs;
}

/**
 * Nom du prélèvement, sur le modèle des enregistrements existants (« 2026-01-13 LPL rejet 2 »,
 * « 2026-11-25 SOLREM 25 m³/h eaux traitées » pour le suivi des performances SOLREM).
 */
export function nomPrelevement(e: EnteteDepot, debitM3h: number | null = null): string {
  if (e.cadre === "Suivi des performances SOLREM") {
    return `${e.date} SOLREM${debitM3h !== null ? ` ${String(debitM3h).replace(".", ",")} m³/h` : ""} ${lieu(e.point) || "rejet 2"}`;
  }
  return `${e.date} ${e.laboratoire.trim()} ${lieu(e.point) || "rejet 2"}`;
}

/** Nom d'un résultat (« Cu 2026-01-13 », « Cu 2026-01-13 eaux brutes »). */
export function nomResultat(symbole: string, e: EnteteDepot): string {
  const l = lieu(e.point);
  return `${symbole} ${e.date}${l ? ` ${l}` : ""}`;
}

/** Libellé court du point dans les noms ; vide pour la sortie décanteur (point historique du rejet 2). */
function lieu(point: string): string {
  if (point.startsWith("Sortie décanteur")) return "";
  if (point.includes("(eaux brutes)")) return "eaux brutes";
  if (point.includes("(eaux traitées)")) return "eaux traitées";
  return point.replace(/\s*\(.*\)$/, "").toLowerCase();
}

/** Le fichier joint doit être un PDF de 5 Mo au plus (contrôle de la signature %PDF). */
export function controlerPdf(nom: string, taille: number, debut: Uint8Array): string | null {
  if (taille === 0) return "Joignez le rapport du laboratoire au format PDF.";
  if (taille > TAILLE_MAX_PDF) return "Le PDF dépasse 5 Mo.";
  const signature = String.fromCharCode(...debut.slice(0, 4));
  if (signature !== "%PDF" || !/\.pdf$/i.test(nom)) return "Le fichier joint n'est pas un PDF.";
  return null;
}
