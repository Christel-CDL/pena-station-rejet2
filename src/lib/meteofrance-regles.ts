// Prévision de pluie J+1 à J+3 depuis l'API publique de Météo-France (portail-api.meteofrance.fr),
// modèle ARPEGE 0,1° Europe, service WCS 2.0.1 (choix de Christel Lacome, 16/12/2026).
// Ce fichier ne contient que des règles pures, testées, sans accès réseau (voir meteofrance.ts).

/** Point de calcul : station Météo-France Bordeaux-Mérignac (33281001), déjà utilisée pour la pluie observée (table MÉTÉO). */
export const POINT_PREVISION = { latitude: 44.830667, longitude: -0.691333, libelle: "Bordeaux-Mérignac (33281001)" } as const;

/** Préfixe des couvertures de précipitations totales au sol (WCS Météo-France). */
export const PREFIXE_PRECIPITATIONS = "TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE___";

/**
 * Couverture WCS de précipitations : identifiant, heure du run (ISO UTC) et durée de cumul en heures.
 * cumulH = null : cumul depuis le début du run (pas de suffixe _PTnH dans l'identifiant).
 */
export type Couverture = { id: string; run: string; cumulH: number | null };

const RE_COUVERTURE = /^TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE___(\d{4}-\d{2}-\d{2})T(\d{2})\.(\d{2})\.(\d{2})Z(?:_PT(\d+)H)?$/;

/** Lit un identifiant de couverture de précipitations ; null si ce n'en est pas un. */
export function lireCouverture(id: string): Couverture | null {
  const m = RE_COUVERTURE.exec(id.trim());
  if (!m) return null;
  return { id: id.trim(), run: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, cumulH: m[5] ? Number(m[5]) : null };
}

/** Identifiants de couverture listés par GetCapabilities (balises wcs:CoverageId). */
export function couverturesDepuisCapacites(xml: string): Couverture[] {
  const ids = [...xml.matchAll(/<(?:wcs:)?CoverageId>\s*([^<]+?)\s*<\/(?:wcs:)?CoverageId>/g)].map((m) => m[1]);
  return [...new Set(ids)].map(lireCouverture).filter((c): c is Couverture => c !== null);
}

/**
 * Couvertures à essayer, run le plus récent d'abord. Pour un même run, on préfère le cumul de 6 h, puis 3 h,
 * puis le cumul depuis le début du run, puis 1 h : c'est ce qui demande le moins d'appels (quota du portail).
 */
export function couverturesAEssayer(couvertures: Couverture[], max = 3): Couverture[] {
  const rang = (c: Couverture) => (c.cumulH === 6 ? 0 : c.cumulH === 3 ? 1 : c.cumulH === null ? 2 : c.cumulH === 1 ? 3 : 4);
  const utilisables = couvertures.filter((c) => c.cumulH === null || 24 % c.cumulH === 0);
  const parRun = new Map<string, Couverture>();
  for (const c of utilisables) {
    const actuel = parRun.get(c.run);
    if (!actuel || rang(c) < rang(actuel)) parRun.set(c.run, c);
  }
  return [...parRun.values()].sort((a, b) => b.run.localeCompare(a.run)).slice(0, max);
}

/**
 * Valeur numérique d'une réponse GetCoverage sur un point (XML GML : tupleList ou doubleOrNilReasonTupleList).
 * null si la réponse n'en contient pas.
 */
export function valeurPoint(xml: string): number | null {
  const m = /<(?:gml:)?(?:doubleOrNilReasonTupleList|tupleList)[^>]*>\s*([^<]+?)\s*<\//.exec(xml);
  if (!m) return null;
  const v = Number(m[1].trim().split(/[\s,]+/)[0]);
  return Number.isFinite(v) ? v : null;
}

const HEURE_MS = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const ajouterJours = (dateIso: string, n: number) => new Date(Date.parse(`${dateIso}T00:00:00Z`) + n * 24 * HEURE_MS).toISOString().slice(0, 10);

/** Les trois jours J+1, J+2, J+3 (AAAA-MM-JJ) après la date du jour donnée. */
export function joursPrevus(aujourdhui: string): [string, string, string] {
  return [ajouterJours(aujourdhui, 1), ajouterJours(aujourdhui, 2), ajouterJours(aujourdhui, 3)];
}

/**
 * Échéances (ISO UTC) à demander pour couvrir la journée `jour`, de 00 h à 24 h TU.
 * - cumul de n heures : une échéance toutes les n heures, de 00 h + n à 24 h (chaque valeur = pluie des n heures écoulées) ;
 * - cumul depuis le run : 00 h et 24 h (la pluie du jour est la différence ; à 00 h, 0 si c'est l'heure du run).
 * null si la journée commence avant le run : la couverture ne la décrit pas entièrement.
 */
export function echeancesDuJour(c: Couverture, jour: string): string[] | null {
  const debut = Date.parse(`${jour}T00:00:00Z`);
  const run = Date.parse(c.run);
  if (debut < run) return null;
  if (c.cumulH === null) return [iso(debut), iso(debut + 24 * HEURE_MS)];
  const pas = c.cumulH * HEURE_MS;
  const echeances: string[] = [];
  for (let t = debut + pas; t <= debut + 24 * HEURE_MS; t += pas) echeances.push(iso(t));
  return echeances;
}

/**
 * Pluie de la journée (mm) à partir des valeurs lues aux échéances de echeancesDuJour.
 * null si une valeur manque (jamais de valeur supposée). Une valeur négative due aux arrondis est ramenée à 0.
 */
export function pluieDuJour(c: Couverture, echeances: string[], valeurs: Map<string, number | null>): number | null {
  if (c.cumulH === null) {
    const [debut, fin] = echeances;
    const a = debut === c.run ? 0 : valeurs.get(debut);
    const b = valeurs.get(fin);
    if (a === null || a === undefined || b === null || b === undefined) return null;
    return Math.max(0, b - a);
  }
  let total = 0;
  for (const e of echeances) {
    const v = valeurs.get(e);
    if (v === null || v === undefined) return null;
    total += v;
  }
  return Math.max(0, total);
}
