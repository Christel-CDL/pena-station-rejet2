import { describe, expect, it } from "vitest";
import { etiquettesVisibles, graduations } from "./graphique";

describe("graduations", () => {
  it("donne 3 à 6 traits ronds couvrant le maximum", () => {
    expect(graduations(17.6)).toEqual([0, 5, 10, 15, 20]);
    expect(graduations(330)).toEqual([0, 100, 200, 300, 400]);
    expect(graduations(280)).toEqual([0, 100, 200, 300]);
    expect(graduations(0)).toEqual([0, 1]);
    for (const m of [0.4, 3, 12.4, 99, 1480, 7310]) {
      const g = graduations(m);
      expect(g.at(-1)).toBeGreaterThanOrEqual(m);
      expect(g.length).toBeGreaterThanOrEqual(3);
      expect(g.length).toBeLessThanOrEqual(6);
    }
  });
});

describe("etiquettesVisibles", () => {
  it("espace les étiquettes et garde toujours la dernière sans chevauchement", () => {
    // 23 jours, 29 px par jour, 46 px minimum : une sur deux, la dernière (22) toujours présente.
    const idx = etiquettesVisibles(23, 29, 46);
    expect(idx[0]).toBe(0);
    expect(idx.at(-1)).toBe(22);
    for (let i = 1; i < idx.length; i++) expect((idx[i] - idx[i - 1]) * 29).toBeGreaterThanOrEqual(46);
    // Cas des « 08/12 09/12 » collées : la régulière trop proche de la dernière est retirée.
    const idx2 = etiquettesVisibles(24, 29, 46);
    expect(idx2.at(-1)).toBe(23);
    expect((23 - (idx2.at(-2) as number)) * 29).toBeGreaterThanOrEqual(46);
  });
  it("étiquette chaque colonne quand la place le permet", () => {
    expect(etiquettesVisibles(2, 300, 46)).toEqual([0, 1]);
    expect(etiquettesVisibles(0, 10, 46)).toEqual([]);
  });
});
