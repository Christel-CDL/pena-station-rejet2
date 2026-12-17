import { describe, expect, it } from "vitest";
import {
  tauxRemplissage,
  CAPACITE_STATION_M3H,
  PARAMETRES_BASSIN,
  debitConseille,
  dernierNiveau,
  dernierePrevision,
  paliersTestes,
  plafondQualite,
  capaciteStation,
  conseilVueEnsemble,
  volumeRuisselle,
} from "./meteo-debit";
import type { DonneesMesures } from "./airtable/mesures";
import type { Prelevement } from "./airtable/mesures-regles";
import type { Releve } from "./airtable/releves-regles";
import type { Meteo } from "./exploitation";

const S = "Sortie résine (eaux traitées)";
const prel = (id: string, date: string, debit: number | null, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point: S, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: "", debitM3h: debit, volume24h: null, observations: "", valide: true, devenir: "Rejeté au milieu", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});
const seuil = (parametreId: string, fluxMax: number | null) => ({
  parametreId, referentiel: "VLE au 01/01/2027" as const, seuil: { concMax: 1, concMin: null, fluxMax, unite: "mg/L", source: "AP", statut: "" },
});
const d: DonneesMesures = {
  prelevements: [
    prel("a", "2026-11-25", 25), prel("b", "2026-11-26", 20, { devenir: "Recirculé vers le bassin" }), prel("c", "2026-11-27", 10),
    prel("nv", "2026-11-28", 30, { valide: false }), prel("e", "2026-11-29", 10, { point: "Bassin (eaux brutes)" }),
  ],
  resultats: [res("a", "cu", 0.0362), res("a", "zn", 0.045), res("b", "cu", 0.05), res("c", "cu", null, 0.005), res("nv", "cu", 1), res("e", "cu", 5)],
  parametres: [
    { id: "cu", nom: "Cuivre", symbole: "Cu", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
  ],
  seuils: [seuil("cu", 11), seuil("zn", 86)],
  journal: [],
};

describe("plafond qualité", () => {
  it("dernier prélèvement d'eaux traitées quantifié, même recirculé ; < LQ ignoré", () => {
    const q = plafondQualite(d, "VLE au 01/01/2027", false)!;
    expect(q.date).toBe("2026-11-26");
    expect(q.parametre).toBe("Cuivre");
    expect(q.m3h).toBeCloseTo(11 / 0.05 / 24, 6);
  });
  it("exemple de la maquette : cuivre à 36,2 µg/L → 12,7 m³/h", () => {
    const seul = { ...d, prelevements: [d.prelevements[0]] };
    expect(plafondQualite(seul, "VLE au 01/01/2027", false)!.m3h).toBeCloseTo(12.66, 2);
  });
  it("aperçu : inclut le non validé ; sans VLE flux : null", () => {
    expect(plafondQualite(d, "VLE au 01/01/2027", true)!.date).toBe("2026-11-28");
    expect(plafondQualite(d, "Proposition Antea vA", false)).toBeNull();
  });
});

describe("débit conseillé", () => {
  it("plus petit plafond connu, provisoire sans plafond efficacité", () => {
    const q = plafondQualite(d, "VLE au 01/01/2027", false);
    expect(debitConseille(q)).toEqual({ m3h: q!.m3h, limitant: "qualité", provisoire: true });
    expect(debitConseille({ ...q!, m3h: 50 })).toEqual({ m3h: CAPACITE_STATION_M3H, limitant: "capacité", provisoire: true });
    expect(debitConseille({ ...q!, m3h: 50 }, 30)).toEqual({ m3h: 30, limitant: "efficacité", provisoire: false });
    expect(debitConseille({ ...q!, m3h: 50 }, null, capaciteStation("VLE au 01/01/2027"))).toEqual({ m3h: 32.4, limitant: "capacité", provisoire: true });
    expect(capaciteStation("VLE en vigueur")).toBe(35);
  });
  it("aucun conseil sans plafond qualité", () => {
    expect(debitConseille(null)).toBeNull();
  });
});

describe("paliers, prévision, bassin", () => {
  it("paliers testés : débits distincts des eaux traitées retenues", () => {
    expect(paliersTestes(d, false)).toEqual([10, 20, 25]);
  });
  it("prévision la plus récente ; total 72 h seulement si complet", () => {
    const m = (date: string, previsions: Meteo["previsions"]): Meteo => ({ date, pluieMerignac: null, pluieSite: null, previsions, source: "Open-Meteo" });
    expect(dernierePrevision([m("2026-12-07", [1, 2, 3]), m("2026-12-08", [4.5, 0, 1.2])])).toMatchObject({ date: "2026-12-08", debut: "2026-12-09", total: 5.7 });
    expect(dernierePrevision([m("2026-12-08", [4.5, null, 1.2])])!.total).toBeNull();
    expect(dernierePrevision([m("2026-12-08", [null, null, null])])).toBeNull();
  });
  it("prévision historisée avec la journée même : elle commence le jour de l'enregistrement", () => {
    const h: Meteo = { date: "2026-12-17", pluieMerignac: null, pluieSite: null, previsionJour: 3.1, previsions: [6.3, 22.3, 8.7], source: "Prévision : Météo-France" };
    expect(dernierePrevision([h])).toMatchObject({ date: "2026-12-17", debut: "2026-12-17", jours: [3.1, 6.3, 22.3, 8.7] });
    expect(dernierePrevision([h])!.total).toBeCloseTo(40.4);
  });
  it("Vue d'ensemble : plafond qualité borné par la capacité de l'unité", () => {
    // Cu 31,9 µg/L le 03/12/2026, VLE flux en vigueur 253 g/j : 330 m³/h, au-delà des 35 m³/h de l'unité.
    expect(conseilVueEnsemble({ parametre: "Cuivre", m3h: 253 / 0.0319 / 24 }, 35)).toEqual({ m3h: 35, limitant: "capacité" });
    expect(conseilVueEnsemble({ parametre: "Cuivre", m3h: 12.7 }, 35)).toEqual({ m3h: 12.7, limitant: "qualité" });
    expect(conseilVueEnsemble(null, 35)).toBeNull();
  });
  it("volume ruisselé : rien sans paramètre", () => {
    expect(volumeRuisselle(10, 2, 0.8)).toBe(160);
    expect(volumeRuisselle(10, null, 0.8)).toBeNull();
    expect(PARAMETRES_BASSIN).toEqual({ surfaceHa: null, coefRuissellement: null, capaciteM3: null, hauteurMaxCm: null });
  });
  it("dernier niveau relevé", () => {
    const r = (date: string, heure: string, hauteur: number | null) => ({ date, heure, hauteur }) as Releve;
    expect(dernierNiveau([r("2026-12-01", "10:00", 120), r("2026-12-02", "09:00", 80), r("2026-12-03", "08:00", null)])).toEqual({ date: "2026-12-02", heure: "09:00", cm: 80 });
  });
});

describe("tauxRemplissage", () => {
  it("hauteur d'eau ÷ hauteur du bassin, en %", () => {
    expect(tauxRemplissage(17, 280)).toBeCloseTo(6.07, 2);
    expect(tauxRemplissage(280, 280)).toBe(100);
  });
  it("null si une donnée manque, jamais de valeur supposée", () => {
    expect(tauxRemplissage(null, 280)).toBeNull();
    expect(tauxRemplissage(17, null)).toBeNull();
    expect(tauxRemplissage(17, 0)).toBeNull();
  });
});
