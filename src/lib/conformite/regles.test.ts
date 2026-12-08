import { describe, expect, it } from "vitest";
import {
  abattement,
  conformiteConcentration,
  conformiteFlux,
  debitMaxConseille,
  fluxDuJour,
  referentielApplicable,
  referentielDepuisCle,
  reserves,
  versMgL,
  volumeDuJour,
  type Mesure,
  type Seuil,
} from "./regles";
import { concentration, flux, nombre } from "../format";

const m = (valeur: number | null, extra: Partial<Mesure> = {}): Mesure => ({
  valeur,
  inferieurLQ: false,
  lq: null,
  unite: "mg/L",
  valeurRapportee: "",
  ...extra,
});
const lq = (lqv: number): Mesure => m(null, { inferieurLQ: true, lq: lqv });
const s = (concMax: number | null, fluxMax: number | null, concMin: number | null = null): Seuil => ({
  concMax,
  concMin,
  fluxMax,
  unite: "mg/L",
  source: "",
  statut: "",
});

// Seuils de l'AP du 23/01/2023 au 01/01/2027, rejet 2 (Airtable SEUILS, vérifiés le 08/12/2026).
const CU_2027 = s(0.011, 11);
const ZN_2027 = s(0.085, 86);
const CD_2027 = s(0.001, 1);
const PH = s(8.5, null, 5.5);

describe("référentiels", () => {
  it("VLE en vigueur jusqu'au 31/12/2026, VLE 2027 ensuite", () => {
    expect(referentielApplicable("2026-12-31")).toBe("VLE en vigueur");
    expect(referentielApplicable("2027-01-01")).toBe("VLE au 01/01/2027");
  });
  it("clé d'URL, sinon référentiel du jour", () => {
    expect(referentielDepuisCle("antea", "2026-12-08")).toBe("Proposition Antea vA");
    expect(referentielDepuisCle("inconnu", "2026-12-08")).toBe("VLE en vigueur");
  });
});

describe("unités", () => {
  it("convertit les µg/L en mg/L", () => {
    expect(versMgL(36.2, "µg/L")).toBeCloseTo(0.0362);
    expect(versMgL(0.05, "mg/L")).toBe(0.05);
  });
});

describe("conformité en concentration", () => {
  it("Cu 36,2 µg/L > 11 µg/L : non conforme", () => {
    expect(conformiteConcentration(m(0.0362), CU_2027)).toBe("non_conforme");
  });
  it("Zn 45 µg/L ≤ 85 µg/L : conforme", () => {
    expect(conformiteConcentration(m(0.045), ZN_2027)).toBe("conforme");
  });
  it("< LQ conforme si LQ ≤ VLE, jamais traité comme 0", () => {
    expect(conformiteConcentration(lq(0.0004), CD_2027)).toBe("conforme");
    expect(conformiteConcentration(lq(0.01), CD_2027)).toBe("non_interpretable");
  });
  it("pH : plage 5,5 – 8,5", () => {
    expect(conformiteConcentration(m(7.2, { unite: "unité pH" }), PH)).toBe("conforme");
    expect(conformiteConcentration(m(9.4, { unite: "unité pH" }), PH)).toBe("non_conforme");
    expect(conformiteConcentration(m(5.4, { unite: "unité pH" }), PH)).toBe("non_conforme");
  });
  it("sans seuil, sans mesure", () => {
    expect(conformiteConcentration(m(203, { unite: "µS/cm" }), null)).toBe("sans_seuil");
    expect(conformiteConcentration(null, CU_2027)).toBe("sans_mesure");
  });
});

describe("flux", () => {
  it("volume : mesure 24 h en priorité, sinon débit × 24 h", () => {
    expect(volumeDuJour(47.91, 25)).toEqual({ m3: 47.91, methode: "mesure_24h" });
    expect(volumeDuJour(null, 25)).toEqual({ m3: 600, methode: "debit_x_24h" });
    expect(volumeDuJour(null, null)).toBeNull();
  });
  it("exemple de contrôle du 25/11 (docs/regles-calcul.md)", () => {
    const v = volumeDuJour(null, 25);
    const cu = fluxDuJour(m(0.0362), v, false);
    expect(cu).toEqual({ type: "valeur", gj: expect.closeTo(21.72, 2) });
    expect(conformiteFlux(cu, CU_2027)).toBe("non_conforme");
    const zn = fluxDuJour(m(0.045), v, false);
    expect(conformiteFlux(zn, ZN_2027)).toBe("conforme");
  });
  it("< LQ : flux « < LQ × volume »", () => {
    const f = fluxDuJour(lq(0.0004), { m3: 600, methode: "debit_x_24h" }, false);
    expect(f).toEqual({ type: "inferieur", gj: expect.closeTo(0.24, 5) });
    expect(conformiteFlux(f, CD_2027)).toBe("conforme");
    const f2 = fluxDuJour(lq(0.01), { m3: 600, methode: "debit_x_24h" }, false);
    expect(conformiteFlux(f2, CD_2027)).toBe("non_interpretable");
  });
  it("eaux recirculées : pas de rejet, pas de flux", () => {
    const f = fluxDuJour(m(0.0362), { m3: 600, methode: "debit_x_24h" }, true);
    expect(f).toEqual({ type: "pas_de_rejet" });
    expect(conformiteFlux(f, CU_2027)).toBe("pas_de_rejet");
  });
  it("pas de VLE flux (pH, Antea) : sans seuil", () => {
    expect(conformiteFlux({ type: "valeur", gj: 3 }, PH)).toBe("sans_seuil");
  });
});

describe("débit maximal conseillé", () => {
  it("Cu 36,2 µg/L → 11 ÷ 0,0362 ÷ 24 = 12,7 m³/h", () => {
    const r = debitMaxConseille([
      { parametre: "Cuivre", mesure: m(0.0362), seuil: CU_2027 },
      { parametre: "Zinc", mesure: m(0.045), seuil: ZN_2027 },
      { parametre: "Cadmium", mesure: lq(0.0004), seuil: CD_2027 },
    ]);
    expect(r?.parametre).toBe("Cuivre");
    expect(r?.m3h).toBeCloseTo(12.66, 1);
  });
});

describe("abattement", () => {
  it("(entrée − sortie) ÷ entrée", () => {
    expect(abattement(m(0.1), m(0.04))).toEqual({ pourcent: expect.closeTo(60, 5), minorant: false });
  });
  it("sortie < LQ : minorant calculé avec la LQ", () => {
    expect(abattement(m(0.02), lq(0.004))).toEqual({ pourcent: expect.closeTo(80, 5), minorant: true });
  });
  it("entrée < LQ : non calculable", () => {
    expect(abattement(lq(0.01), m(0.005))).toBeNull();
  });
});

describe("réserves Eurofins", () => {
  it("▲ et #", () => {
    expect(reserves("7,2 ▲#")).toEqual(["accréditation retirée", "délai d'analyse dépassé"]);
    expect(reserves("45 µg/L")).toEqual([]);
  });
});

describe("format", () => {
  it("nombres et concentrations en français", () => {
    expect(nombre(21.72)).toBe("21,7");
    expect(concentration(0.0362, false, null, "mg/L", true)).toBe("36,2 µg/L");
    expect(concentration(null, true, 0.0004, "mg/L", true)).toBe("< 0,4 µg/L");
    expect(concentration(7.2, false, null, "unité pH", false)).toBe("7,2");
    expect(flux(35400)).toBe("35,4 kg/j");
    expect(flux(1.2, true)).toBe("< 1,2 g/j");
  });
});
