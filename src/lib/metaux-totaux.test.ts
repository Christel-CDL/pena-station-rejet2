import { describe, expect, it } from "vitest";
import { COMPOSANTS_METAUX_TOTAUX, COMPOSANTS_METAUX_TOTAUX_2, seuilMetauxTotaux, sommeMetauxTotaux } from "./metaux-totaux";
import type { Mesure } from "./conformite/regles";

const m = (valeur: number | null, inferieurLQ = false, lq: number | null = null): Mesure => ({ valeur, inferieurLQ, lq, unite: "mg/L", valeurRapportee: "" });

describe("métaux totaux", () => {
  it("somme complète des dix métaux (Fe + Al rendus ensemble)", () => {
    const r = sommeMetauxTotaux(new Map(COMPOSANTS_METAUX_TOTAUX.map((n) => [n, m(0.1)])));
    expect(r?.mesure).toMatchObject({ valeur: 0.9, inferieurLQ: false });
    expect(r?.manquants).toEqual([]);
  });
  it("< LQ compté à sa LQ, jamais 0 : la somme devient un majorant", () => {
    const r = sommeMetauxTotaux(new Map([["Cuivre", m(0.03)], ["Cadmium", m(null, true, 0.001)]]));
    expect(r?.mesure).toMatchObject({ valeur: null, inferieurLQ: true, lq: 0.031 });
  });
  it("composants non analysés listés, jamais supposés", () => {
    const r = sommeMetauxTotaux(new Map([["Cuivre", m(0.03)], ["Zinc", m(0.04)]]));
    expect(r?.mesure.valeur).toBe(0.07);
    expect(r?.manquants).toEqual(["Pb", "Cr", "Ni", "Sn", "Cd", "Hg", "Fe + Al"]);
  });
  it("aucun composant ou < LQ sans LQ : pas de somme", () => {
    expect(sommeMetauxTotaux(new Map([["DCO", m(20)]]))).toBeNull();
    expect(sommeMetauxTotaux(new Map([["Cuivre", m(0.03)], ["Cadmium", m(null, true, null)]]))).toBeNull();
  });
  it("seconde somme : Mn + Fe + Co + Ni + Cu + Zn + Ag + Pb, manquants listés", () => {
    const mesures = new Map([["Fer", m(1.17)], ["Cobalt", m(0.0024)], ["Argent", m(0.00069)], ["Cuivre", m(0.03)], ["Chrome total", m(5)]]);
    const r = sommeMetauxTotaux(mesures, COMPOSANTS_METAUX_TOTAUX_2);
    expect(r?.mesure.valeur).toBe(1.20309);
    expect(r?.manquants).toEqual(["Mn", "Ni", "Zn", "Pb"]);
  });
  it("VLE 15 mg/L (AP), pas de valeur Antea", () => {
    expect(seuilMetauxTotaux("VLE en vigueur")?.concMax).toBe(15);
    expect(seuilMetauxTotaux("VLE au 01/01/2027")?.concMax).toBe(15);
    expect(seuilMetauxTotaux("Proposition Antea vA")).toBeNull();
  });
});
