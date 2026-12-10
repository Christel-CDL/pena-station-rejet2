import { describe, expect, it } from "vitest";
import { SUIVI_JOURNAL, entreesAReprendre, evenementDeReprise, jourParis, sourceReprise, versEntreeSuivi, type EntreeSuivi } from "./suivi-reprise";

const C = SUIVI_JOURNAL.CHAMPS;
const e = (id: string, date: string, texte = "Point du jour avec SOLREM."): EntreeSuivi => ({ id, date, texte, origine: "Réunion / Entretien" });

describe("lecture d'une entrée du journal de l'app de suivi", () => {
  it("date en heure de Paris, texte obligatoire", () => {
    expect(jourParis("2026-12-09T23:30:00.000Z")).toBe("2026-12-10");
    expect(versEntreeSuivi("recAAAAAAAAAAAAAA", { [C.DATE]: "2026-12-10T13:30:00.000Z", [C.DESCRIPTION]: " Texte ", [C.ORIGINE]: { name: "Visite terrain" } }))
      .toEqual({ id: "recAAAAAAAAAAAAAA", date: "2026-12-10", texte: "Texte", origine: "Visite terrain" });
    expect(versEntreeSuivi("x", { [C.DATE]: "2026-12-10T13:30:00.000Z" })).toBeNull();
  });
});

describe("entrées à reprendre", () => {
  const AUJ = "2026-12-10";
  it("récentes, non reprises, hors envois du rejet 2, les plus récentes d'abord", () => {
    const entrees = [
      e("recAAAAAAAAAAAAAA", "2026-12-02"),
      e("recBBBBBBBBBBBBBB", "2026-12-10"),
      e("recCCCCCCCCCCCCCC", "2026-10-01"), // trop ancienne
      e("recDDDDDDDDDDDDDD", "2026-12-09", "[Station du rejet 2] Passage en recirculation"), // pas de boucle
      e("recEEEEEEEEEEEEEE", "2026-12-08"), // déjà reprise
    ];
    const journal = [{ source: `${sourceReprise(e("recEEEEEEEEEEEEEE", "2026-12-08"))} (repris de l'app de suivi par X)` }];
    expect(entreesAReprendre(entrees, journal, AUJ).map((x) => x.id)).toEqual(["recBBBBBBBBBBBBBB", "recAAAAAAAAAAAAAA"]);
  });
});

describe("événement repris", () => {
  it("date et source viennent du suivi, jamais du formulaire", () => {
    const v = evenementDeReprise(
      { titre: "Essai à 12 m³/h", type: "Intervention SOLREM", statut: "Pour information", description: "Essai à débit réduit.", date: "2026-01-01", source: "autre" },
      e("recBBBBBBBBBBBBBB", "2026-12-10"),
      "2026-12-10",
    );
    expect(v.ok && v.valeur).toMatchObject({ date: "2026-12-10", source: "App de suivi PENA, compte rendu du 10/12/2026 (réf. suivi recBBBBBBBBBBBBBB)" });
  });
  it("description relue obligatoire", () => {
    expect(evenementDeReprise({ titre: "x", type: "Jalon", statut: "Pour information", description: " " }, e("recBBBBBBBBBBBBBB", "2026-12-10"), "2026-12-10").ok).toBe(false);
  });
});
