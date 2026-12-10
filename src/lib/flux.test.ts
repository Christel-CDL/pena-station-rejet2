import { describe, expect, it } from "vitest";
import { construireFlux, regrouper } from "./flux";
import type { DonneesMesures } from "./airtable/mesures";
import type { Prelevement } from "./airtable/mesures-regles";

const S = "Sortie résine (eaux traitées)";
const prel = (id: string, date: string, debit: number | null, devenir: Prelevement["devenir"], extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point: S, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: "", debitM3h: debit, volume24h: null, observations: "", valide: true, devenir, ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});
const seuil = (parametreId: string, referentiel: "VLE au 01/01/2027" | "Proposition Antea vA", concMax: number, fluxMax: number | null) => ({
  parametreId, referentiel, seuil: { concMax, concMin: null, fluxMax, unite: "mg/L", source: "AP", statut: "" },
});

const d: DonneesMesures = {
  prelevements: [
    prel("s17", "2026-11-17", 10, "Recirculé vers le bassin"), prel("s18", "2026-11-18", 10, "Recirculé vers le bassin"),
    prel("s24", "2026-11-24", 20, "À confirmer"), prel("s25", "2026-11-25", 25, "Rejeté au milieu"),
    prel("s26", "2026-11-26", 25, "Rejeté au milieu", { volume24h: 300 }),
    prel("nv", "2026-11-27", 25, "Rejeté au milieu", { valide: false }),
  ],
  resultats: [
    res("s17", "cu", 0.06), res("s18", "cu", 0.05), res("s24", "cu", 0.0256), res("s24", "zn", 0.03),
    res("s25", "cu", 0.0362), res("s25", "zn", 0.045), res("s25", "ni", null, 0.004), res("s25", "ph", 7.2),
    res("s26", "cu", 0.03), res("nv", "cu", 1),
  ],
  parametres: [
    { id: "cu", nom: "Cuivre", symbole: "Cu", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "ni", nom: "Nickel", symbole: "Ni", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "ph", nom: "pH", symbole: "pH", unite: "unité pH", famille: "Physico-chimie", suiviArrete: true },
  ],
  seuils: [seuil("cu", "VLE au 01/01/2027", 0.011, 11), seuil("zn", "VLE au 01/01/2027", 0.085, 86), seuil("ni", "VLE au 01/01/2027", 0.044, 44), seuil("cu", "Proposition Antea vA", 0.06, null)],
  journal: [],
};

describe("flux", () => {
  const f = construireFlux(d, "VLE au 01/01/2027", false);
  const ligne = (id: string) => f.lignes.find((l) => l.prelevement.id === id)!;

  it("exemple de contrôle du 25/11 (docs/regles-calcul.md)", () => {
    const cu = ligne("s25").cellules.get("cu")!;
    expect(cu.flux).toEqual({ type: "valeur", gj: expect.closeTo(21.72, 2) });
    expect(cu.etat).toBe("non_conforme");
    expect(ligne("s25").cellules.get("zn")?.etat).toBe("conforme");
    expect(ligne("s25").debitMax?.m3h).toBeCloseTo(12.66, 1);
    expect(ligne("s25").debitMax?.parametre).toBe("Cuivre");
  });

  it("< LQ : flux majorant avec la LQ, jamais 0", () => {
    expect(ligne("s25").cellules.get("ni")).toMatchObject({ flux: { type: "inferieur", gj: expect.closeTo(2.4, 5) }, etat: "conforme" });
  });

  it("eaux recirculées : pas de rejet, ni conformité ni débit conseillé", () => {
    expect(ligne("s17").cellules.get("cu")).toEqual({ flux: { type: "pas_de_rejet" }, etat: "pas_de_rejet", pourcent: null });
    expect(ligne("s17").debitMax).toBeNull();
    expect(ligne("s17").recircule).toBe(true);
  });

  it("à confirmer : calculé comme rejeté, et signalé", () => {
    expect(ligne("s24").aConfirmer).toBe(true);
    expect(ligne("s24").cellules.get("cu")?.etat).toBe("non_conforme");
    expect(ligne("s25").aConfirmer).toBe(false);
  });

  it("volume mesuré sur 24 h prioritaire sur débit × 24 h", () => {
    expect(ligne("s26").volume).toEqual({ m3: 300, methode: "mesure_24h" });
    expect(ligne("s25").volume).toEqual({ m3: 600, methode: "debit_x_24h" });
    expect(ligne("s26").cellules.get("cu")?.pourcent).toBeCloseTo(81.8, 1);
  });

  it("colonnes : paramètres avec VLE flux seulement ; validés seulement", () => {
    expect(f.colonnes.map((c) => c.parametre.id)).toEqual(["cu", "zn", "ni"]);
    expect(f.lignes.map((l) => l.prelevement.id)).not.toContain("nv");
    expect(f.nonValides).toBe(1);
  });

  it("Antea sans VLE flux : aucune colonne", () => {
    expect(construireFlux(d, "Proposition Antea vA", false).colonnes).toEqual([]);
  });

  it("regroupement des recirculations consécutives", () => {
    expect(regrouper(f.lignes).map((g) => (g.type === "recircule" ? g.lignes.length : g.ligne.libelle))).toEqual([2, "24/11", "25/11", "26/11"]);
  });
});

describe("flux : référence avant finition (sortie du décanteur)", () => {
  const DEC = "Sortie décanteur (avant unité de finition)";
  const avecRef: DonneesMesures = {
    ...d,
    prelevements: [
      ...d.prelevements,
      prel("d13", "2026-01-13", null, "", { point: DEC, volume24h: 45.3, laboratoire: "LPL" }),
      prel("d2025", "2025-06-11", null, "", { point: DEC, volume24h: 100 }),
    ],
    resultats: [...d.resultats, res("d13", "cu", 0.105), res("d2025", "cu", 1)],
  };
  const f = construireFlux(avecRef, "VLE au 01/01/2027", false);
  it("campagne de 2026 en tête, rejetée, volume mesuré, sans débit conseillé ; 2025 écartée", () => {
    const l = f.lignes[0];
    expect(f.lignes.map((x) => x.prelevement.id).filter((id) => id.startsWith("d"))).toEqual(["d13"]);
    expect(l.avantFinition).toBe(true);
    expect([l.recircule, l.aConfirmer, l.debitMax]).toEqual([false, false, null]);
    expect(l.volume?.methode).not.toBe("debit_x_24h");
    expect(l.cellules.get("cu")?.flux?.type).toBe("valeur");
    expect(f.lignes.filter((x) => !x.avantFinition).every((x) => x.prelevement.point !== DEC)).toBe(true);
  });
});

describe("flux : volume du jour au compteur (décision du 10/12/2026)", () => {
  const DEC = "Sortie décanteur (avant unité de finition)";
  const avecCompteur: DonneesMesures = {
    ...d,
    prelevements: [...d.prelevements, prel("dc", "2026-11-25", 25, "", { point: DEC })],
    resultats: [...d.resultats, res("dc", "cu", 0.03)],
    compteur: [
      { date: "2026-11-24", heure: "10:24", index: 511, debit: 20 },
      { date: "2026-11-25", heure: "10:24", index: 795, debit: 25 },
    ],
  };
  const f = construireFlux(avecCompteur, "VLE au 01/01/2027", false);
  const ligne = (id: string) => f.lignes.find((l) => l.prelevement.id === id)!;

  it("25/11 : 284 m³ au compteur en 24 h au lieu de 25 m³/h × 24 h = 600 m³", () => {
    expect(ligne("s25").volume).toMatchObject({ m3: 284, methode: "compteur" });
    expect(ligne("s25").cellules.get("cu")?.flux).toEqual({ type: "valeur", gj: expect.closeTo(10.28, 2) });
  });

  it("mesure sur 24 h toujours prioritaire ; sortie du décanteur jamais au compteur de l'unité", () => {
    expect(ligne("s26").volume?.methode).toBe("mesure_24h");
    expect(ligne("dc").volume?.methode).toBe("debit_x_24h");
  });
});
