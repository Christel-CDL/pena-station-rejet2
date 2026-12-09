// Paramètres du bassin du rejet 2 (décision du 09/12/2026) : « à renseigner » tant qu'ils ne sont pas connus,
// saisis dans l'application par l'administratrice ou le pilotage. Chaque modification est signée, datée et sourcée,
// et conservée dans l'historique (jamais réécrit). Module pur, testé.
import { PARAMETRES_BASSIN_FIELDS as F } from "@/lib/airtable/constants";
import { PARAMETRES_BASSIN, type ParametresBassin } from "@/lib/meteo-debit";
import { dateLongue } from "@/lib/format";
import { lireNombre } from "@/lib/saisie-regles";

export type CleBassin = keyof ParametresBassin;

/** Bornes de plausibilité (refus des fautes de frappe, pas des valeurs rares). */
export const DEFINITIONS: Record<CleBassin, { libelle: string; unite: string; min: number; max: number; aide: string }> = {
  surfaceHa: { libelle: "Surface du bassin versant", unite: "ha", min: 0.01, max: 1000, aide: "Surface drainée vers le bassin du rejet 2, en hectares." },
  coefRuissellement: { libelle: "Coefficient de ruissellement", unite: "", min: 0.01, max: 1, aide: "Entre 0 et 1 (part de la pluie qui ruisselle)." },
  capaciteM3: { libelle: "Capacité utile du bassin", unite: "m³", min: 1, max: 1_000_000, aide: "Volume utilisable du bassin." },
  hauteurMaxCm: { libelle: "Hauteur d'eau correspondant à la capacité utile", unite: "cm", min: 1, max: 5000, aide: "Hauteur d'eau quand le bassin est plein. Information seulement : le niveau relevé n'y est pas rapporté, la relation hauteur–volume du bassin n'étant pas établie." },
  seuilBouesCm: { libelle: "Seuil de vidange : hauteur de boues dans le décanteur lamellaire", unite: "cm", min: 1, max: 1000, aide: "Hauteur de boues à partir de laquelle une vidange est demandée au prestataire vidangeur (consigne du constructeur ou du vidangeur)." },
  seuilHcSeparateurCm: { libelle: "Seuil de vidange : couche d'hydrocarbures dans le séparateur", unite: "cm", min: 0.1, max: 500, aide: "Épaisseur d'hydrocarbures à partir de laquelle une vidange est demandée (notice du séparateur, souvent liée au volume de stockage)." },
};
export const CLES_BASSIN = Object.keys(DEFINITIONS) as CleBassin[];

export type ParametreBassin = {
  id: string;
  cle: CleBassin;
  valeur: number | null;
  source: string;
  modifieLe: string;
  historique: string;
};

const t = (v: unknown) => (typeof v === "string" ? v : "");

export function versParametre(id: string, c: Record<string, unknown>): ParametreBassin | null {
  const cle = t(c[F.CLE]).trim();
  if (!(CLES_BASSIN as string[]).includes(cle)) return null;
  const v = c[F.VALEUR];
  return {
    id,
    cle: cle as CleBassin,
    valeur: typeof v === "number" && Number.isFinite(v) ? v : null,
    source: t(c[F.SOURCE]),
    modifieLe: t(c[F.MODIFIE_LE]),
    historique: t(c[F.HISTORIQUE]),
  };
}

/** Valeurs utilisées par les calculs ; un paramètre absent ou vide reste null (« à renseigner »). */
export function valeursBassin(ps: ParametreBassin[]): ParametresBassin {
  const r: ParametresBassin = { ...PARAMETRES_BASSIN };
  for (const p of ps) r[p.cle] = p.valeur;
  return r;
}

const fr = (n: number | null) => (n === null ? "(vide)" : String(n).replace(".", ","));

export type ModificationBassin = { valeur: number | null; source: string };

/**
 * Contrôle d'une modification : nombre dans les bornes, ou vide (le paramètre redevient « à renseigner ») ;
 * source obligatoire (plan, étude, relevé, estimation…) ; refus si rien ne change.
 */
export function validerParametre(
  brut: { valeur?: string; source?: string },
  avant: ParametreBassin,
): { ok: true; valeur: ModificationBassin } | { ok: false; erreur: string } {
  const d = DEFINITIONS[avant.cle];
  const v = lireNombre(brut.valeur);
  if (v !== null && Number.isNaN(v)) return { ok: false, erreur: `${d.libelle} : nombre attendu.` };
  if (v !== null && (v < d.min || v > d.max)) {
    return { ok: false, erreur: `${d.libelle} : valeur hors plage plausible (${fr(d.min)} à ${fr(d.max)}${d.unite ? ` ${d.unite}` : ""}).` };
  }
  const source = (brut.source ?? "").trim().replace(/\s+/g, " ").slice(0, 500);
  if (source.length < 3) return { ok: false, erreur: "Indiquez la source de la valeur (plan, étude, relevé, estimation…)." };
  if (v === avant.valeur && source === avant.source.trim()) return { ok: false, erreur: "Rien n'a changé." };
  return { ok: true, valeur: { valeur: v, source } };
}

/** Ligne d'historique : « 09/12/2026, Nom : 2,5 → 3 ha. Source : … ». */
export function ligneHistoriqueBassin(aujourdhui: string, auteur: string, avant: ParametreBassin, m: ModificationBassin): string {
  const u = DEFINITIONS[avant.cle].unite;
  return `${dateLongue(aujourdhui)}, ${auteur || "compte sans nom"} : ${fr(avant.valeur)} → ${fr(m.valeur)}${u ? ` ${u}` : ""}. Source : ${m.source}`;
}

export function historiqueBassinComplete(ancien: string, ligne: string): string {
  return ancien.trim() ? `${ancien.trim()}\n${ligne}` : ligne;
}
