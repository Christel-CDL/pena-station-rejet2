// Outils de mise en page des graphiques SVG rendus côté serveur. Module pur, testé.

/** Graduations « rondes » de 0 à au moins max, 3 à 6 traits (pas de 1, 2, 2,5 ou 5 × 10^n). */
export function graduations(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const brut = max / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? 10 * p;
  const n = Math.ceil(max / pas - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => Math.round(i * pas * 1e6) / 1e6);
}

/**
 * Indices des colonnes dont l'étiquette d'axe s'affiche : une sur k, avec un écart d'au moins ecartMin
 * pixels ; la dernière colonne est toujours étiquetée, et l'étiquette régulière qui la précède est
 * retirée si elle la toucherait (dates collées en bout d'axe).
 */
export function etiquettesVisibles(n: number, pas: number, ecartMin: number): number[] {
  if (n <= 0) return [];
  const k = Math.max(1, Math.ceil(ecartMin / Math.max(pas, 1e-9)));
  const idx: number[] = [];
  for (let i = 0; i < n; i += k) idx.push(i);
  const dernier = n - 1;
  if (idx.at(-1) !== dernier) {
    while (idx.length > 0 && (dernier - (idx.at(-1) as number)) * pas < ecartMin) idx.pop();
    idx.push(dernier);
  }
  return idx;
}
