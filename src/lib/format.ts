// Mise en forme française des nombres et dates, côté app :
// Airtable renvoie des précisions d'affichage erronées (CLAUDE.md).

const SIGNIF = new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 3 });

/** Nombre à 3 chiffres significatifs, au format français (virgule décimale). */
export function nombre(n: number): string {
  if (!Number.isFinite(n)) return "—";
  // Pas de notation à 3 chiffres pour les grands nombres entiers (1 554 m³ et non 1 550).
  if (Math.abs(n) >= 1000) return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n);
  return SIGNIF.format(n);
}

export function pourcent(n: number): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n)} %`;
}

/** "2026-11-25" → "25/11" */
export function dateCourte(iso: string): string {
  const [, m, j] = iso.split("-");
  return j && m ? `${j}/${m}` : iso;
}

/** "2026-11-25" → "25/11/2026" */
export function dateLongue(iso: string): string {
  const [a, m, j] = iso.split("-");
  return j && m && a ? `${j}/${m}/${a}` : iso;
}

/**
 * Concentration stockée en mg/L, affichée en µg/L pour les métaux (comme les rapports
 * Eurofins récents), en mg/L sinon. Une valeur < LQ reste « < LQ », jamais 0.
 */
export function concentration(
  valeurMgL: number | null,
  inferieurLQ: boolean,
  lqMgL: number | null,
  unite: string,
  enMicrogrammes: boolean,
): string {
  const base = inferieurLQ ? lqMgL : valeurMgL;
  if (base === null) return "—";
  const prefixe = inferieurLQ ? "< " : "";
  if (unite !== "mg/L") return `${prefixe}${nombre(base)}${unite && unite !== "unité pH" ? ` ${unite}` : ""}`;
  if (enMicrogrammes) return `${prefixe}${nombre(base * 1000)} µg/L`;
  return `${prefixe}${nombre(base)} mg/L`;
}

/** Flux en g/j, ou en kg/j au-delà de 1 000 g/j. */
export function flux(gj: number, inferieur = false): string {
  const prefixe = inferieur ? "< " : "";
  if (gj >= 1000) return `${prefixe}${nombre(gj / 1000)} kg/j`;
  return `${prefixe}${nombre(gj)} g/j`;
}
