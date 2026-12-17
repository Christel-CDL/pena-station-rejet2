import { describe, expect, it } from "vitest";
import { SUIVI, aRemonterAuSuivi, entreeSuivi, evenementsDeSaisie } from "./journal-auto";
import type { Saisie } from "./saisie-regles";

const s = (extra: Partial<Saisie> = {}): Saisie => ({
  date: "2026-12-10", heure: "09:30", etat: "Rejet ouvert", passageId: "a", motifImprevu: null, mesures: {}, voyants: { voyantBoues: null, voyantHc: null },
  echantillons: false, refEchantillons: "", observations: "", panne: false, actions: [], compteRendu: "Mesures faites, RAS.", intervenantId: null, ...extra,
});

describe("événements tirés d'une saisie", () => {
  it("un passage ordinaire : une entrée « Passage » avec le compte rendu et le résumé du relevé", () => {
    const evs = evenementsDeSaisie(
      s({ etat: "Pas de rejet", actions: ["Mesures in situ", "Relevé du compteur et du bassin"], compteRendu: "Bassin bas, pompe à l'arrêt.", mesures: { index: 2029, hauteur: 15 }, voyants: { voyantBoues: "Vert", voyantHc: "Vert" } }),
      "Pas de rejet",
      "SOLREM",
    );
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ titre: "Passage SOLREM", type: "Passage", statut: "Pour information", presenceSolrem: true, source: "Saisie terrain du 10/12/2026 à 09:30 (SOLREM)" });
    expect(evs[0].description.replace(/[\u202f\u00a0]/g, " ")).toBe(
      "Actions : Mesures in situ, Relevé du compteur et du bassin.\nBassin bas, pompe à l'arrêt.\n" +
        "Relevé de 09:30 : pas de rejet ; index compteur 2 029 m³ ; hauteur d'eau du bassin 15 cm ; voyants du décanteur : boues vert, hydrocarbures vert.",
    );
    expect(aRemonterAuSuivi(evs[0])).toBe(false);
  });
  it("début de recirculation seulement", () => {
    const [, ev] = evenementsDeSaisie(s({ etat: "Recirculation", mesures: { phSortie: 9.1 } }), "Rejet ouvert", "SOLREM");
    expect(ev).toMatchObject({ titre: "Passage en recirculation", type: "Recirculation", statut: "Pour information", presenceSolrem: true });
    expect(ev.description).toContain("pH sortie : 9,1");
    expect(ev.source).toBe("Saisie terrain du 10/12/2026 à 09:30 (SOLREM)");
    expect(evenementsDeSaisie(s({ etat: "Recirculation" }), "Recirculation", "SOLREM")).toHaveLength(1);
    expect(evenementsDeSaisie(s({ etat: "Recirculation" }), null, null)).toHaveLength(2);
  });
  it("panne : incident ouvert décrit par l'observation", () => {
    const [, ev] = evenementsDeSaisie(s({ panne: true, observations: "Pompe 2 à l'arrêt" }), "Rejet ouvert", "PENA Métaux");
    expect(ev).toMatchObject({ titre: "Panne ou anomalie signalée au passage", type: "Incident", statut: "Ouvert", description: "Pompe 2 à l'arrêt", presenceSolrem: false });
  });
});

describe("remontée à l'app de suivi PENA", () => {
  it("incidents, recirculations et demandes d'entretien seulement", () => {
    expect(aRemonterAuSuivi({ type: "Incident", titre: "x" })).toBe(true);
    expect(aRemonterAuSuivi({ type: "Vidange", titre: "Voyant d'alarme au rouge" })).toBe(true);
    expect(aRemonterAuSuivi({ type: "Recirculation", titre: "Passage en recirculation" })).toBe(true);
    expect(aRemonterAuSuivi({ type: "Réglage", titre: "x" })).toBe(false);
    expect(aRemonterAuSuivi({ type: "Jalon", titre: "x" })).toBe(false);
  });
  it("entrée à valider rattachée au sujet SOLREM, sans nom de personne", () => {
    const [, ev] = evenementsDeSaisie(s({ panne: true, observations: "Fuite vanne" }), null, "SOLREM");
    const f = entreeSuivi(ev, "https://station.exemple/");
    const C = SUIVI.CHAMPS;
    expect(f[C.STATUT]).toBe("À valider");
    expect(f[C.TACHE]).toEqual(["recKdQLQpAvUQZlJv"]);
    expect(f[C.LIEN]).toBe("https://station.exemple/exploitation");
    expect(f[C.DATE]).toBe("2026-12-10T12:00:00.000Z");
    expect(String(f[C.RESUME])).toContain("[Station du rejet 2] Panne ou anomalie signalée au passage – 10/12/2026");
    expect(entreeSuivi(ev, undefined)[C.LIEN]).toBeUndefined();
  });
});
