import { describe, expect, it } from "vitest";
import { analysesAValider, nombreAValider } from "./validation";
import type { Prelevement } from "./airtable/mesures-regles";
import type { DonneesMesures } from "./airtable/mesures";

const prel = (id: string, date: string, point: string, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: `R-${date}`, debitM3h: 25, volume24h: null, observations: "", valide: false, devenir: "Rejeté au milieu", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});
const seuil = (parametreId: string, concMax: number, fluxMax: number | null) => ({
  parametreId, referentiel: "VLE en vigueur" as const,
  seuil: { concMax, concMin: null, fluxMax, unite: "mg/L", source: "AP", statut: "" },
});

const donnees: DonneesMesures = {
  prelevements: [
    prel("b", "2026-12-03", "Sortie résine (eaux traitées)"),
    prel("a", "2026-12-01", "Sortie résine (eaux traitées)"),
    prel("v", "2026-11-25", "Sortie résine (eaux traitées)", { valide: true }),
    prel("e", "2026-12-02", "Bassin (eaux brutes)"),
    prel("r", "2026-12-04", "Sortie résine (eaux traitées)", { devenir: "Recirculé vers le bassin" }),
    prel("autre", "2026-12-01", "Sortie résine (eaux traitées)", { rejet: "Rejet 1" }),
  ],
  resultats: [
    res("a", "cu", 0.5), res("a", "hc", 4),
    res("b", "cu", 0.1), res("b", "hc", null, 0.1),
    res("e", "cu", 3), res("r", "cu", 0.5),
  ],
  parametres: [
    { id: "cu", nom: "Cuivre", symbole: "Cu", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "hc", nom: "Hydrocarbures totaux", symbole: "HCT", unite: "mg/L", famille: "Hydrocarbures", suiviArrete: true },
  ],
  seuils: [seuil("cu", 0.25, 253), seuil("hc", 5, 5000)],
  journal: [],
};

describe("analyses à valider", () => {
  const liste = analysesAValider(donnees);

  it("ne retient que les prélèvements non validés du rejet 2, du plus ancien au plus récent", () => {
    expect(liste.map((a) => a.prelevement.id)).toEqual(["a", "e", "b", "r"]);
    expect(liste[0].referentiel).toBe("VLE en vigueur");
  });

  it("signale un dépassement de VLE en concentration et en flux, sans « × n »", () => {
    const a = liste.find((x) => x.prelevement.id === "a")!;
    expect(a.depassements).toHaveLength(1);
    expect(a.depassements[0].code).toBe("vle");
    expect(a.depassements[0].detail).toMatch(/concentration 0,5 mg\/L pour une VLE de 0,25 mg\/L/);
    expect(a.depassements[0].detail).toMatch(/flux .* g\/j pour une VLE de 253 g\/j/);
    expect(a.depassements[0].detail).not.toMatch(/×/);
  });

  it("alerte hydrocarbures à 70 % de la VLE, pas pour une valeur < LQ", () => {
    expect(liste.find((x) => x.prelevement.id === "a")!.alerteHc).not.toBeNull();
    expect(liste.find((x) => x.prelevement.id === "b")!.alerteHc).toBeNull();
  });

  it("aucune alerte sur les eaux brutes", () => {
    const e = liste.find((x) => x.prelevement.id === "e")!;
    expect(e.sortie).toBe(false);
    expect(e.depassements).toEqual([]);
  });

  it("eaux recirculées (indiqué par SOLREM) : pas de rejet, donc pas d'alerte de dépassement", () => {
    expect(liste.find((x) => x.prelevement.id === "r")!.depassements).toEqual([]);
  });
});

describe("pastille de l'onglet Validation", () => {
  it("compte les prélèvements du rejet 2 non validés, et eux seuls", () => {
    const liste = [
      prel("a", "2026-12-02", "Sortie unité de finition", { valide: false }),
      prel("b", "2026-12-02", "Entrée unité de finition", { valide: false }),
      prel("c", "2026-11-25", "Sortie unité de finition", { valide: true }),
      prel("d", "2026-12-03", "Sortie unité de finition", { valide: false, rejet: "Rejet 1" }),
    ];
    expect(nombreAValider(liste)).toBe(2);
    expect(nombreAValider([])).toBe(0);
  });
});
