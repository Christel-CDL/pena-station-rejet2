// Reconstitution des lignes d'une page PDF à partir des fragments de texte positionnés (pur, testé).

export type Fragment = { x: number; y: number; texte: string };

/** Regroupe les fragments de même hauteur (à 2,5 points près), de haut en bas, cellules de gauche à droite séparées par « | ». */
export function lignesDesFragments(fragments: Fragment[], tolerance = 2.5): string[] {
  const tries = [...fragments].sort((a, b) => b.y - a.y || a.x - b.x);
  const lignes: { y: number; fragments: Fragment[] }[] = [];
  for (const f of tries) {
    const l = lignes.find((x) => Math.abs(x.y - f.y) < tolerance);
    if (l) l.fragments.push(f);
    else lignes.push({ y: f.y, fragments: [f] });
  }
  return lignes.map((l) => l.fragments.sort((a, b) => a.x - b.x).map((f) => f.texte.trim()).join(" | "));
}
