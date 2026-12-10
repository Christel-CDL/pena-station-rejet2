import { describe, expect, it } from "vitest";
import { controlerEntete, controlerPdf, doublons, lireValeur, nomPrelevement, nomResultat, uniteParDefaut, type EnteteDepot } from "./depot-rapport";
import type { Prelevement } from "./airtable/mesures-regles";

const entete: EnteteDepot = {
  date: "2026-01-13", point: "Sortie décanteur (avant unité de finition)", type: "Moyen 24 h",
  cadre: "Autosurveillance arrêté préfectoral", laboratoire: "LPL", numeroRapport: "1235989",
};
const prel = (extra: Partial<Prelevement>): Prelevement => ({
  id: "x", nom: "x", date: "2026-02-04", rejet: "Rejet 2", point: "Sortie décanteur (avant unité de finition)", type: "Moyen 24 h",
  cadre: "", laboratoire: "LPL", numeroRapport: "", debitM3h: null, volume24h: 447, observations: "", valide: true, devenir: "", ...extra,
});

describe("lecture d'une valeur du rapport", () => {
  it("convertit les µg/L en mg/L et garde le texte du rapport", () => {
    expect(lireValeur("105", "µg/L", "mg/L")).toEqual({ valeur: 0.105, inferieurLQ: false, lq: null, rapportee: "105 µg/L" });
    expect(lireValeur("1 625", "µg/L", "mg/L")).toMatchObject({ valeur: 1.625 });
    expect(lireValeur("0,0911", "µg/L", "mg/L")).toMatchObject({ valeur: 0.0000911 });
    expect(lireValeur("0,75", "mg/L", "mg/L")).toMatchObject({ valeur: 0.75, rapportee: "0,75 mg/L" });
  });
  it("une valeur < LQ reste < LQ, jamais 0", () => {
    expect(lireValeur("< 5", "µg/L", "mg/L")).toEqual({ valeur: null, inferieurLQ: true, lq: 0.005, rapportee: "<5 µg/L" });
    expect(lireValeur("<0", "mg/L", "mg/L")).toMatch(/0/);
  });
  it("pH : pas de conversion", () => {
    expect(lireValeur("7,6", "unité pH", "unité pH")).toMatchObject({ valeur: 7.6, rapportee: "7,6 unité pH" });
    // Réserves Eurofins conservées dans la valeur rapportée (affichées ▲ # dans les tableaux) ; « * » ignoré.
    expect(lireValeur("▲ # 7,1", "unité pH", "unité pH")).toMatchObject({ valeur: 7.1, rapportee: "▲ # 7,1 unité pH" });
    expect(lireValeur("* 31,9", "µg/L", "mg/L")).toMatchObject({ valeur: 0.0319, rapportee: "31,9 µg/L" });
    expect(lireValeur("▲ #", "mg/L", "mg/L")).toMatch(/illisible/);
  });
  it("case vide : rien ; texte illisible : erreur", () => {
    expect(lireValeur("  ", "mg/L", "mg/L")).toBeNull();
    expect(lireValeur("n.d.", "mg/L", "mg/L")).toMatch(/illisible/);
  });
  it("unité par défaut : µg/L pour les métaux", () => {
    expect(uniteParDefaut({ famille: "Métaux", unite: "mg/L" })).toBe("µg/L");
    expect(uniteParDefaut({ famille: "Physico-chimie", unite: "mg/L" })).toBe("mg/L");
    expect(uniteParDefaut({ famille: "Physico-chimie", unite: "unité pH" })).toBe("unité pH");
  });
});

describe("doublons", () => {
  it("même n° de rapport, quelle que soit la date", () => {
    expect(doublons([prel({ numeroRapport: "1235 989", date: "2026-01-14" })], entete)).toHaveLength(1);
  });
  it("même date, point et laboratoire", () => {
    expect(doublons([prel({ date: "2026-01-13", laboratoire: "lpl" })], entete)[0]).toMatch(/existe déjà/);
  });
  it("même n° de dossier à un autre point (Eurofins : eaux traitées et eaux brutes) : pas de doublon", () => {
    expect(doublons([prel({ numeroRapport: "1235 989", point: "Bassin (eaux brutes)" })], entete)).toEqual([]);
  });
  it("autre date ou autre point : pas de doublon", () => {
    expect(doublons([prel({}), prel({ date: "2026-01-13", point: "Bassin (eaux brutes)" })], entete)).toEqual([]);
  });
});

describe("contrôles", () => {
  it("en-tête complet", () => {
    expect(controlerEntete(entete, "2026-12-09")).toEqual([]);
    expect(controlerEntete({ ...entete, date: "2027-01-01", numeroRapport: " " }, "2026-12-09")).toHaveLength(2);
  });
  it("noms sur le modèle existant", () => {
    expect(nomPrelevement(entete)).toBe("2026-01-13 LPL rejet 2");
    expect(nomResultat("Cu", entete)).toBe("Cu 2026-01-13");
    const entree = { ...entete, point: "Bassin (eaux brutes)" };
    expect(nomPrelevement(entree)).toBe("2026-01-13 LPL eaux brutes");
    expect(nomResultat("Cu", entree)).toBe("Cu 2026-01-13 eaux brutes");
    const solrem = { ...entete, cadre: "Suivi des performances SOLREM", laboratoire: "Eurofins Saverne", point: "Sortie résine (eaux traitées)" };
    expect(nomPrelevement(solrem, 25)).toBe("2026-01-13 SOLREM 25 m³/h eaux traitées");
    expect(nomResultat("Cu", solrem)).toBe("Cu 2026-01-13 eaux traitées");
  });
  it("PDF : signature, extension et taille", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7");
    expect(controlerPdf("r.pdf", 1000, pdf)).toBeNull();
    expect(controlerPdf("r.pdf", 0, pdf)).toMatch(/Joignez/);
    expect(controlerPdf("r.pdf", 6 * 1024 * 1024, pdf)).toMatch(/5 Mo/);
    expect(controlerPdf("r.xls", 1000, new TextEncoder().encode("PK\u0003\u0004"))).toMatch(/pas un PDF/);
  });
});
