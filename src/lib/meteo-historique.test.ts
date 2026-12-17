import { describe, expect, it } from "vitest";
import { METEO_FIELDS as M } from "./airtable/constants";
import type { Meteo } from "./exploitation";
import type { Prevision } from "./meteo-debit";
import { aDejaUnePrevision, ecritureHistorique, horodatageParis } from "./meteo-historique";

const prevision: Prevision = { date: "2026-12-17", debut: "2026-12-17", source: "", jours: [3.14, 6.33, 22.3, 8.73], total: 40.5 };
const runs = ["2026-12-17T00:00:00Z", "2026-12-17T12:00:00Z"];
const ligne = (extra: Partial<Meteo> = {}): Meteo => ({ id: "recJ", date: "2026-12-17", pluieMerignac: null, pluieSite: null, previsions: [null, null, null], source: "", ...extra });

describe("historique des prévisions (table MÉTÉO)", () => {
  it("crée la ligne du jour, valeurs au dixième, source datée", () => {
    const e = ecritureHistorique(prevision, runs, "2026-12-17", [], "17/12/2026 à 14:05")!;
    expect(e.id).toBeNull();
    expect(e.champs).toMatchObject({ [M.JOUR]: "2026-12-17", [M.DATE]: "2026-12-17", [M.PREVISION_J0]: 3.1, [M.PREVISION_J1]: 6.3, [M.PREVISION_J2]: 22.3, [M.PREVISION_J3]: 8.7 });
    expect(e.champs[M.SOURCE]).toBe(
      "Prévision : Météo-France, modèle ARPEGE, calcul du 17/12 à 1 h et 13 h (heure de Paris), secteur de Mérignac ; enregistrée par l'application le 17/12/2026 à 14:05",
    );
  });
  it("complète une ligne existante sans toucher à la pluie observée ni effacer sa source", () => {
    const e = ecritureHistorique(prevision, runs, "2026-12-17", [ligne({ pluieMerignac: 1.2, source: "Import Mérignac" })], "17/12/2026 à 14:05")!;
    expect(e.id).toBe("recJ");
    expect(e.champs[M.DATE]).toBeUndefined();
    expect(e.champs[M.PLUIE_MERIGNAC]).toBeUndefined();
    expect(String(e.champs[M.SOURCE])).toMatch(/^Import Mérignac ; prévision : Météo-France/);
  });
  it("jamais réécrite : une prévision déjà présente ce jour-là est gardée", () => {
    expect(aDejaUnePrevision(ligne({ previsionJour: 0 }))).toBe(true);
    expect(aDejaUnePrevision(ligne({ previsions: [null, 2, null] }))).toBe(true);
    expect(ecritureHistorique(prevision, runs, "2026-12-17", [ligne({ previsionJour: 2 })], "x")).toBeNull();
  });
  it("rien à écrire pour une prévision d'un autre jour, sans la journée en cours ou vide", () => {
    expect(ecritureHistorique({ ...prevision, date: "2026-12-16", debut: "2026-12-16" }, runs, "2026-12-17", [], "x")).toBeNull();
    expect(ecritureHistorique({ ...prevision, debut: "2026-12-18" }, runs, "2026-12-17", [], "x")).toBeNull();
    expect(ecritureHistorique({ ...prevision, jours: [null, null, null, null] }, runs, "2026-12-17", [], "x")).toBeNull();
  });
  it("jour inconnu : champ laissé vide, jamais 0", () => {
    const e = ecritureHistorique({ ...prevision, jours: [null, 6.33, 22.3, 8.73] }, runs, "2026-12-17", [], "x")!;
    expect(e.champs[M.PREVISION_J0]).toBeUndefined();
  });
  it("horodatage en heure de Paris", () => {
    expect(horodatageParis(new Date("2026-12-17T13:05:00Z"))).toBe("17/12/2026 à 14:05");
  });
});
