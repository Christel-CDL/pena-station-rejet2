// Écran « Météo et débit » (maquettes/Meteo.dc.html) : règles pures, testées, sans accès réseau.
// Le calcul complet (volume ruisselé, volume d'eau dans le bassin) relève de la phase 3 : il attend le raccordement des sondes de niveau,
// l'automate et trois paramètres du bassin non encore fournis (PASSATION.md, § points ouverts).
// Rien n'est supposé : un paramètre manquant est affiché « à renseigner », jamais remplacé par une valeur type.
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { Releve } from "@/lib/airtable/releves-regles";
import { debitMaxConseille, type Referentiel } from "@/lib/conformite/regles";
import type { Meteo } from "@/lib/exploitation";
import { POINTS_SORTIE, estRetenu, trierParDate } from "@/lib/vue-ensemble";
import { decalerJours } from "@/lib/saisie-regles";

/**
 * Paramètres du bassin du rejet 2, à fournir par PENA ou SOLREM (null = non renseigné).
 * - surfaceHa : surface du bassin versant (ha) ;
 * - coefRuissellement : coefficient de ruissellement (0 à 1) ;
 * - capaciteM3 : volume utile du bassin (m³) ;
 * - hauteurMaxCm : hauteur du bassin, hauteur d'eau à pleine capacité (cm), pour le taux de remplissage provisoire.
 */
export type ParametresBassin = {
  surfaceHa: number | null;
  coefRuissellement: number | null;
  capaciteM3: number | null;
  hauteurMaxCm: number | null;
};

/** Valeurs par défaut : rien de renseigné (les valeurs réelles sont lues dans Airtable, table PARAMÈTRES DU BASSIN). */
export const PARAMETRES_BASSIN: ParametresBassin = {
  surfaceHa: null,
  coefRuissellement: null,
  capaciteM3: null,
  hauteurMaxCm: null,
};

/** Débit nominal maximal de la station : palier Q6 du plan d'essais SOLREM (docs/SOLREM_acces_donnees.md). */
export const CAPACITE_STATION_M3H = 35;
/** Débit maximal conseillé avec les VLE au 01/01/2027 : 32,40 m³/h, et non 35 (C. Lacome, 09/12/2026). */
export const CAPACITE_VLE_2027_M3H = 32.4;

/** Plafond « capacité » selon le référentiel choisi. */
export function capaciteStation(referentiel: Referentiel): number {
  return referentiel === "VLE au 01/01/2027" ? CAPACITE_VLE_2027_M3H : CAPACITE_STATION_M3H;
}

/**
 * Prévision de pluie : date à laquelle elle a été établie, premier jour couvert (`debut`), pluie par journée à partir de
 * `debut` (null = inconnue) et total seulement si tous les jours sont connus.
 */
export type Prevision = { date: string; debut: string; source: string; jours: (number | null)[]; total: number | null };

/**
 * Prévision la plus récente de la table MÉTÉO : journée même (si enregistrée, depuis le 17/12/2026) puis J+1 à J+3 ;
 * total seulement si tous les jours sont connus.
 */
export function dernierePrevision(meteo: Meteo[]): Prevision | null {
  const m = [...meteo]
    .filter((x) => (x.previsionJour ?? null) !== null || x.previsions.some((p) => p !== null))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  if (!m) return null;
  const avecJour = (m.previsionJour ?? null) !== null;
  const jours = avecJour ? [m.previsionJour as number, ...m.previsions] : [...m.previsions];
  const total = jours.every((p) => p !== null) ? (jours as number[]).reduce((s, p) => s + p, 0) : null;
  return { date: m.date, debut: avecJour ? m.date : decalerJours(m.date, 1), source: m.source, jours, total };
}

/** Volume ruisselé (m³) = pluie (mm) × surface (ha) × 10 × coefficient ; null si un terme manque. */
export function volumeRuisselle(pluieMm: number | null, surfaceHa: number | null, coef: number | null): number | null {
  if (pluieMm === null || surfaceHa === null || coef === null) return null;
  return pluieMm * surfaceHa * 10 * coef;
}

/** Dernier niveau du bassin relevé (cm), avec sa date et son heure. */
export function dernierNiveau(releves: Releve[]): { date: string; heure: string; cm: number } | null {
  const r = releves
    .filter((x) => x.hauteur !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure))
    .at(-1);
  return r ? { date: r.date, heure: r.heure, cm: r.hauteur as number } : null;
}

// Le niveau relevé est la hauteur d'eau dans le bassin indiquée par SOLREM (sondes de niveau), prise telle quelle.

/**
 * Taux de remplissage provisoire (%) = hauteur d'eau ÷ hauteur du bassin (demande de C. Lacome du 17/12/2026, qui remplace
 * la décision du 09/12/2026 de ne pas le calculer). Rapport de hauteurs : il ne vaut le rapport de volumes que si les parois
 * sont verticales. À remplacer par le % remonté par les sondes (phase 3). null si une donnée manque.
 */
export function tauxRemplissage(hauteurCm: number | null, hauteurBassinCm: number | null): number | null {
  if (hauteurCm === null || hauteurBassinCm === null || hauteurBassinCm <= 0) return null;
  return (hauteurCm / hauteurBassinCm) * 100;
}

export type PlafondQualite = { date: string; parametre: string; m3h: number; concentrationMgL: number; fluxMaxGj: number };

/**
 * Plafond « qualité » : débit tel que concentration × débit × 24 h reste sous la VLE en flux,
 * pour le paramètre le plus limitant du dernier prélèvement d'eaux traitées retenu (quel que soit son devenir :
 * la concentration en sortie est ce qui compte pour conseiller un débit). Null si aucun paramètre quantifié n'a de VLE flux.
 */
export function plafondQualite(d: DonneesMesures, referentiel: Referentiel, inclureNonValides: boolean): PlafondQualite | null {
  const sorties = trierParDate(d.prelevements.filter((p) => POINTS_SORTIE.includes(p.point) && estRetenu(p, inclureNonValides)));
  const noms = new Map(d.parametres.map((p) => [p.id, p.nom]));
  for (const p of [...sorties].reverse()) {
    const lignes = d.resultats
      .filter((r) => r.prelevementId === p.id)
      .map((r) => ({
        parametre: noms.get(r.parametreId) ?? "",
        mesure: r.mesure,
        seuil: d.seuils.find((s) => s.parametreId === r.parametreId && s.referentiel === referentiel)?.seuil ?? null,
      }));
    const max = debitMaxConseille(lignes);
    if (!max) continue;
    const l = lignes.find((x) => x.parametre === max.parametre)!;
    return { date: p.date, parametre: max.parametre, m3h: max.m3h, concentrationMgL: l.mesure.valeur as number, fluxMaxGj: l.seuil!.fluxMax as number };
  }
  return null;
}

/**
 * Débit conseillé de la Vue d'ensemble : plafond qualité de la dernière analyse (VLE flux ÷ concentration ÷ 24 h), jamais
 * au-delà de la capacité de l'unité. Le plafond qualité suppose une concentration inchangée quand le débit augmente :
 * au-delà des paliers testés, c'est une extrapolation, d'où la borne (correction du 17/12/2026 : 330 m³/h affichés).
 */
export function conseilVueEnsemble(
  qualite: { parametre: string; m3h: number } | null,
  capacite: number,
): { m3h: number; limitant: "capacité" | "qualité" } | null {
  if (!qualite) return null;
  return qualite.m3h < capacite ? { m3h: qualite.m3h, limitant: "qualité" } : { m3h: capacite, limitant: "capacité" };
}

/** Débits de traitement déjà testés (paliers), d'après les prélèvements d'eaux traitées retenus. */
export function paliersTestes(d: DonneesMesures, inclureNonValides: boolean): number[] {
  const debits = d.prelevements
    .filter((p) => POINTS_SORTIE.includes(p.point) && estRetenu(p, inclureNonValides) && p.debitM3h !== null)
    .map((p) => p.debitM3h as number);
  return [...new Set(debits)].sort((a, b) => a - b);
}

export type Conseil = { m3h: number; limitant: "qualité" | "efficacité" | "capacité"; provisoire: boolean };

/**
 * Débit conseillé = le plus petit des plafonds connus. Le plafond « efficacité » n'est pas encore fixé
 * (paliers 30 et 35 m³/h à réaliser) : le conseil est donc provisoire. Proposition seulement.
 */
export function debitConseille(
  qualite: PlafondQualite | null,
  plafondEfficacite: number | null = null,
  capacite: number = CAPACITE_STATION_M3H,
): Conseil | null {
  if (!qualite) return null; // sans plafond qualité, aucun conseil : la capacité seule ne garantit pas la conformité
  const candidats: { m3h: number; limitant: Conseil["limitant"] }[] = [
    { m3h: capacite, limitant: "capacité" },
    { m3h: qualite.m3h, limitant: "qualité" },
  ];
  if (plafondEfficacite !== null) candidats.push({ m3h: plafondEfficacite, limitant: "efficacité" });
  const min = candidats.reduce((a, b) => (b.m3h < a.m3h ? b : a));
  return { ...min, provisoire: plafondEfficacite === null };
}
