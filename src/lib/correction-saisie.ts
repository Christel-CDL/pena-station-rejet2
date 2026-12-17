// Correction d'un relevé de terrain par l'administratrice (PASSATION : « une correction par l'admin est tracée »).
// Module pur, testé. L'auteur, l'organisme, l'origine et le compte qui a saisi ne se corrigent jamais :
// la mesure reste signée de qui l'a faite ; la correction est signée à part, avec son motif.
import { RELEVES_FIELDS as R } from "@/lib/airtable/constants";
import { versReleve, type Releve } from "@/lib/airtable/releves-regles";
import { CLES_MESURES, CLES_VOYANTS, ETATS_REJET, ETATS_VOYANT, MESURES, NON_RELEVE, VOYANTS, lireNombre, type CleMesure, type Erreur } from "@/lib/saisie-regles";
import { dateLongue } from "@/lib/format";

export type ReleveCorrigeable = Releve & {
  organisme: string;
  origine: string;
  echantillons: boolean;
  refEchantillons: string;
  historique: string;
  corrigeLe: string;
  passageIds: string[];
};

const t = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");

export function versReleveCorrigeable(id: string, c: Record<string, unknown>): ReleveCorrigeable | null {
  const r = versReleve(id, c);
  if (!r) return null;
  return {
    ...r,
    etat: t(c[R.ETAT_REJET]),
    organisme: t(c[R.ORGANISME]),
    origine: t(c[R.ORIGINE]),
    echantillons: c[R.ECHANTILLONS] === true,
    refEchantillons: t(c[R.REF_ECHANTILLONS]),
    historique: t(c[R.HISTORIQUE_CORRECTIONS]),
    corrigeLe: t(c[R.CORRIGE_LE]),
    passageIds: Array.isArray(c[R.PASSAGES]) ? (c[R.PASSAGES] as unknown[]).filter((x): x is string => typeof x === "string") : [],
  };
}

/** Champs corrigeables, dans l'ordre d'affichage de l'historique. */
type Valeur = string | number | boolean | null;
type Champ = { cle: string; libelle: string; type: "date" | "heure" | "etat" | "nombre" | "voyant" | "case" | "texte"; airtable: string; max?: number };

const CHAMP_MESURE: Record<CleMesure, string> = {
  phEntree: R.PH_ENTREE,
  phSortie: R.PH_SORTIE,
  tempEntree: R.TEMP_ENTREE,
  tempSortie: R.TEMP_SORTIE,
  condEntree: R.COND_ENTREE,
  condSortie: R.COND_SORTIE,
  turbEntree: R.TURB_ENTREE,
  turbSortie: R.TURB_SORTIE,
  index: R.INDEX_COMPTEUR,
  debit: R.DEBIT,
  hauteur: R.HAUTEUR_BASSIN,
  pluie: R.PLUIE,
};

export const CHAMPS_CORRIGEABLES: Champ[] = [
  { cle: "date", libelle: "Date", type: "date", airtable: R.DATE },
  { cle: "heure", libelle: "Heure", type: "heure", airtable: R.HEURE },
  { cle: "etat", libelle: "État du rejet", type: "etat", airtable: R.ETAT_REJET },
  ...CLES_MESURES.map((cle): Champ => ({ cle, libelle: MESURES[cle].libelle, type: "nombre", airtable: CHAMP_MESURE[cle] })),
  ...CLES_VOYANTS.map((cle): Champ => ({ cle, libelle: VOYANTS[cle].libelle, type: "voyant", airtable: cle === "voyantBoues" ? R.VOYANT_BOUES : R.VOYANT_HC })),
  { cle: "echantillons", libelle: "Échantillons envoyés", type: "case", airtable: R.ECHANTILLONS },
  { cle: "refEchantillons", libelle: "Référence des échantillons", type: "texte", airtable: R.REF_ECHANTILLONS, max: 200 },
  { cle: "observations", libelle: "Observations", type: "texte", airtable: R.OBSERVATIONS, max: 2000 },
  { cle: "compteRendu", libelle: "Compte rendu du passage", type: "texte", airtable: R.COMPTE_RENDU, max: 2500 },
  { cle: "valide", libelle: "Validé CDL", type: "case", airtable: R.VALIDE_CDL },
];

/** Valeur actuelle d'un champ corrigeable. */
export function valeurActuelle(r: ReleveCorrigeable, cle: string): Valeur {
  switch (cle) {
    case "date": return r.date;
    case "heure": return r.heure;
    case "etat": return r.etat;
    case "echantillons": return r.echantillons;
    case "refEchantillons": return r.refEchantillons;
    case "observations": return r.observations;
    case "compteRendu": return r.compteRendu;
    case "valide": return r.valide;
    default: return (r as unknown as Record<string, number | null>)[cle] ?? null;
  }
}

/** Valeurs pré-remplies du formulaire (nombres à la française, cases « on »). */
export function valeursFormulaire(r: ReleveCorrigeable): Record<string, string> {
  const v: Record<string, string> = {};
  for (const c of CHAMPS_CORRIGEABLES) {
    const x = valeurActuelle(r, c.cle);
    if (c.type === "case") v[c.cle] = x === true ? "on" : "";
    else if (c.type === "voyant") v[c.cle] = x === null || x === "" ? NON_RELEVE : String(x);
    else if (typeof x === "number") v[c.cle] = String(x).replace(".", ",");
    else v[c.cle] = x === null ? "" : String(x);
  }
  return v;
}

/** Valeur lisible dans l'historique : nombres à la française, champ vide explicite. */
export function afficherValeur(type: Champ["type"], x: Valeur): string {
  if (type === "case") return x === true ? "oui" : "non";
  if (type === "voyant") return x === null || x === "" ? "non relevé" : String(x).toLowerCase();
  if (x === null || x === "") return "(vide)";
  if (typeof x === "number") return String(x).replace(".", ",");
  if (type === "date") return dateLongue(String(x));
  if (type === "texte") {
    const s = String(x).replace(/\s+/g, " ");
    return `« ${s.length > 80 ? `${s.slice(0, 80)}…` : s} »`;
  }
  return String(x);
}

export type Changement = { cle: string; libelle: string; avant: string; apres: string };
export type Correction = { champs: Record<string, unknown>; changements: Changement[]; motif: string };

function dateValide(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
}

export const MOTIF_MIN = 5;

/**
 * Contrôle la correction et calcule ce qui change. Mêmes bornes que la saisie terrain ;
 * pas de fenêtre de retard (une erreur ancienne doit pouvoir être corrigée) ; un champ vidé est une correction
 * (« (vide) » dans l'historique, jamais 0). Index compteur : s'il est modifié (ou déplacé dans le temps),
 * il doit rester entre les relevés qui l'encadrent.
 */
export function validerCorrection(
  brut: Record<string, string>,
  avant: ReleveCorrigeable,
  ctx: { aujourdhui: string; autres: { date: string; heure: string; index: number | null }[] },
): { ok: true; valeur: Correction } | { ok: false; erreurs: Erreur[] } {
  const erreurs: Erreur[] = [];
  const nouvelles: Record<string, Valeur> = {};

  for (const c of CHAMPS_CORRIGEABLES) {
    const texte = (brut[c.cle] ?? "").trim();
    switch (c.type) {
      case "date":
        if (!dateValide(texte)) erreurs.push({ champ: c.cle, message: "Date invalide." });
        else if (texte > ctx.aujourdhui) erreurs.push({ champ: c.cle, message: "La date ne peut pas être dans le futur." });
        else nouvelles[c.cle] = texte;
        break;
      case "heure":
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(texte)) erreurs.push({ champ: c.cle, message: "Heure invalide (format HH:MM)." });
        else nouvelles[c.cle] = texte;
        break;
      case "etat":
        if (!(ETATS_REJET as readonly string[]).includes(texte)) erreurs.push({ champ: c.cle, message: "Indiquez l'état du rejet." });
        else nouvelles[c.cle] = texte;
        break;
      case "nombre": {
        const v = lireNombre(texte);
        const b = MESURES[c.cle as CleMesure];
        if (v === null) nouvelles[c.cle] = null;
        else if (Number.isNaN(v)) erreurs.push({ champ: c.cle, message: `${b.libelle} : nombre attendu.` });
        else if (v < b.min || v > b.max) erreurs.push({ champ: c.cle, message: `${b.libelle} : valeur hors plage plausible (${b.min} à ${b.max}).` });
        else nouvelles[c.cle] = v;
        break;
      }
      case "voyant":
        if ((ETATS_VOYANT as readonly string[]).includes(texte)) nouvelles[c.cle] = texte;
        else if (texte === NON_RELEVE || texte === "") nouvelles[c.cle] = null;
        else erreurs.push({ champ: c.cle, message: `${c.libelle} : indiquez vert, rouge ou « non relevé ».` });
        break;
      case "case":
        nouvelles[c.cle] = brut[c.cle] === "on";
        break;
      case "texte":
        nouvelles[c.cle] = texte.slice(0, c.max ?? 2000);
        break;
    }
  }

  const index = nouvelles.index;
  const date = nouvelles.date;
  const heure = nouvelles.heure;
  // Contrôle seulement si l'index ou sa position (date, heure) change : une incohérence ancienne
  // ne doit pas empêcher de corriger un autre champ du relevé.
  const indexTouche = index !== avant.index || date !== avant.date || heure !== avant.heure;
  if (indexTouche && typeof index === "number" && typeof date === "string" && typeof heure === "string") {
    const cle = (x: { date: string; heure: string }) => `${x.date} ${x.heure}`;
    const ici = `${date} ${heure}`;
    const avecIndex = ctx.autres.filter((x): x is { date: string; heure: string; index: number } => x.index !== null);
    const precedent = avecIndex.filter((x) => cle(x) <= ici).reduce<number | null>((m, x) => (m === null || x.index > m ? x.index : m), null);
    const suivant = avecIndex.filter((x) => cle(x) > ici).reduce<number | null>((m, x) => (m === null || x.index < m ? x.index : m), null);
    if (precedent !== null && index < precedent) {
      erreurs.push({ champ: "index", message: `L'index ne peut pas être inférieur à celui d'un relevé antérieur (${String(precedent).replace(".", ",")} m³).` });
    } else if (suivant !== null && index > suivant) {
      erreurs.push({ champ: "index", message: `L'index ne peut pas dépasser celui d'un relevé postérieur (${String(suivant).replace(".", ",")} m³).` });
    }
  }

  const motif = (brut.motif ?? "").trim().replace(/\s+/g, " ").slice(0, 500);
  if (motif.length < MOTIF_MIN) erreurs.push({ champ: "motif", message: "Indiquez le motif de la correction (fiche papier, faute de frappe, unité…)." });

  if (erreurs.length > 0) return { ok: false, erreurs };

  const champs: Record<string, unknown> = {};
  const changements: Changement[] = [];
  for (const c of CHAMPS_CORRIGEABLES) {
    const a = valeurActuelle(avant, c.cle);
    const n = nouvelles[c.cle];
    const identiques = c.type === "texte" ? (a ?? "") === (n ?? "") : a === n;
    if (identiques) continue;
    // Airtable : un champ vidé s'envoie à null (texte vide pour les textes), une case décochée à false.
    champs[c.airtable] = c.type === "texte" ? n || null : n;
    changements.push({ cle: c.cle, libelle: c.libelle, avant: afficherValeur(c.type, a), apres: afficherValeur(c.type, n) });
  }
  if (changements.length === 0) return { ok: false, erreurs: [{ champ: "motif", message: "Aucune valeur n'a changé : rien à corriger." }] };
  return { ok: true, valeur: { champs, changements, motif } };
}

/** Ligne ajoutée à l'historique du relevé : date, auteur de la correction, changements, motif. */
export function ligneHistorique(aujourdhui: string, correcteur: string, c: Correction): string {
  const liste = c.changements.map((x) => `${x.libelle} : ${x.avant} → ${x.apres}`).join(" ; ");
  return `${dateLongue(aujourdhui)}, correction par ${correcteur || "un compte sans nom"} — ${liste}. Motif : ${c.motif}`;
}

/** Historique complété (le plus ancien en premier), jamais réécrit. */
export function historiqueComplete(ancien: string, ligne: string): string {
  return ancien.trim() ? `${ancien.trim()}\n${ligne}` : ligne;
}

/** Avertissements après correction : ce que l'application ne recalcule pas d'elle-même. */
export function avertissements(c: Correction, aUnPassage: boolean): string[] {
  const cles = new Set(c.changements.map((x) => x.cle));
  const a: string[] = [];
  if (cles.has("date") && aUnPassage) a.push("La date du passage lié n'est pas modifiée : vérifiez le planning des passages.");
  if (cles.has("etat")) a.push("Le journal d'exploitation n'est pas mis à jour automatiquement : ajoutez ou corrigez l'événement de recirculation si nécessaire.");
  return a;
}

/** Suppression d'un relevé : motif obligatoire et confirmation explicite. */
export function validerSuppression(brut: Record<string, string>): { ok: true; motif: string } | { ok: false; erreurs: Erreur[] } {
  const erreurs: Erreur[] = [];
  const motif = (brut.motif ?? "").trim().replace(/\s+/g, " ").slice(0, 500);
  if (motif.length < MOTIF_MIN) erreurs.push({ champ: "motif", message: "Indiquez le motif de la suppression (doublon, saisie de test, mauvais relevé…)." });
  if (brut.confirmation !== "on") erreurs.push({ champ: "confirmation", message: "Cochez la case de confirmation." });
  return erreurs.length > 0 ? { ok: false, erreurs } : { ok: true, motif };
}

/** Ligne ajoutée à l'historique du relevé supprimé (le relevé reste dans Airtable). */
export function ligneSuppression(aujourdhui: string, auteur: string, motif: string): string {
  return `${dateLongue(aujourdhui)}, suppression par ${auteur || "un compte sans nom"}. Motif : ${motif}`;
}
