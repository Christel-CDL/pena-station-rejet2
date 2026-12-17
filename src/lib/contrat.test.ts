import { describe, expect, it } from "vitest";
import {
  ajouterHistorique,
  controlerAvis,
  controlerDecision,
  controlerDepot,
  etape,
  lireMontant,
  nomSituation,
  prochainNumero,
  synthese,
  trierPostes,
  versSituation,
  type Poste,
  type Situation,
} from "./contrat";
import { SITUATIONS_FIELDS as S } from "./airtable/constants";

const poste = (p: string, montant: number | null, facture = 0, pourMemoire = false): Poste => ({
  id: p, poste: p, libelle: p, chapitre: "", montant, pourMemoire, facture,
});
const situation = (nom: string, extra: Partial<Situation> = {}): Situation => ({
  id: nom, nom, date: "2026-11-27", montantHT: 1000, bonAPayer: "À examiner", avis: null, commentaireAvis: "", avisLe: "",
  decisionLe: "", motifDecision: "", deposeeLe: "", pdf: null, historique: "", ...extra,
});

describe("contrat : lecture et synthèse", () => {
  it("lit une situation Airtable ; bon à payer vide = à examiner", () => {
    const s = versSituation("r", { [S.NOM]: "Situation n° 3 - décembre 2026", [S.MONTANT_HT]: 500, [S.AVIS_CDL]: { name: "Favorable" } })!;
    expect(s.bonAPayer).toBe("À examiner");
    expect(s.avis).toBe("Favorable");
    expect(etape(s)).toBe("decision_attendue");
    expect(versSituation("r", {})).toBeNull();
  });

  it("trie les postes dans l'ordre du bordereau", () => {
    expect(trierPostes([poste("2.10", 1), poste("1.2", 1), poste("2.2", 1)]).map((p) => p.poste)).toEqual(["1.2", "2.2", "2.10"]);
  });

  it("facturé = situations au bon à payer accordé ; postes pour mémoire exclus du montant commandé", () => {
    const s = synthese(
      [poste("1.1", 1000), poste("1.5", null, 0, true), poste("2.1", 3000)],
      [situation("n° 1", { bonAPayer: "Validé", montantHT: 1500 }), situation("n° 2", { bonAPayer: "Validé avec réserve", montantHT: 500 }),
        situation("n° 3", { bonAPayer: "Refusé", montantHT: 900 }), situation("n° 4", { montantHT: 100 })],
    );
    expect(s).toEqual({ commande: 4000, facture: 2000, reste: 2000, partFacturee: 50, situationsPayables: 2, enCours: 1 });
  });
});

describe("contrat : dépôt d'une situation par SOLREM", () => {
  const existantes = [situation("Situation n° 1 - octobre 2026"), situation("Situation n° 2 - novembre 2026")];

  it("propose le numéro suivant et nomme la situation", () => {
    expect(prochainNumero(existantes)).toBe(3);
    expect(nomSituation(3, "2026-12-29")).toBe("Situation n° 3 - décembre 2026");
  });

  it("lit les montants à la française", () => {
    expect(lireMontant("10 914,00")).toBe(10914);
    expect(lireMontant("36738.5 €")).toBe(36738.5);
    expect(lireMontant("12,345")).toBeNaN();
  });

  it("refuse un doublon, une date future, un montant illisible", () => {
    const r = controlerDepot({ numero: "2", date: "2027-01-05", montantHT: "abc", observations: "" }, existantes, "2026-12-09");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs).toHaveLength(3);
    const ok = controlerDepot({ numero: "3", date: "2026-12-09", montantHT: "8 000", observations: " RAS " }, existantes, "2026-12-09");
    expect(ok).toEqual({ ok: true, valeur: { numero: 3, date: "2026-12-09", montantHT: 8000, observations: "RAS" } });
  });
});

describe("contrat : avis puis décision, jamais réécrits", () => {
  it("étapes : reporting soumis, corrigé, confirmé, puis avis et décision", () => {
    expect(etape(situation("a"))).toBe("reporting_a_generer");
    expect(etape(situation("a"), "Soumis à SOLREM")).toBe("confirmation_solrem");
    expect(etape(situation("a"), "Correction demandée")).toBe("correction_demandee");
    expect(etape(situation("a"), "Confirmé par SOLREM")).toBe("avis_attendu");
    expect(etape(situation("a", { avis: "Favorable" }), "Confirmé par SOLREM")).toBe("decision_attendue");
    expect(etape(situation("a", { bonAPayer: "Refusé" }), "Soumis à SOLREM")).toBe("decidee");
  });

  it("avis de l'administratrice : après confirmation SOLREM, motif exigé s'il n'est pas favorable, une seule fois", () => {
    expect(controlerAvis(situation("a"), "Soumis à SOLREM", "Favorable", "")).toEqual({ ok: false, erreur: "Le reporting de la période doit d'abord être confirmé par SOLREM." });
    expect(controlerAvis(situation("a"), "Confirmé par SOLREM", "Défavorable", "").ok).toBe(false);
    expect(controlerAvis(situation("a"), "Confirmé par SOLREM", "Favorable", "")).toEqual({ ok: true, avis: "Favorable" });
    expect(controlerAvis(situation("a", { avis: "Favorable" }), "Confirmé par SOLREM", "Défavorable", "changement d'avis").ok).toBe(false);
  });

  it("décision du pilotage : possible sans avis (mentionné), motif exigé sauf validation simple, une seule fois", () => {
    expect(controlerDecision(situation("a"), "Soumis à SOLREM", "Validé", "")).toEqual({
      ok: true, decision: "Validé", mentions: ["sans avis CDL", "reporting non confirmé par SOLREM (Soumis à SOLREM)"],
    });
    expect(controlerDecision(situation("a"), null, "Validé", "")).toEqual({ ok: true, decision: "Validé", mentions: ["sans avis CDL", "sans reporting de la période"] });
    const avisee = situation("a", { avis: "Favorable avec réserve" });
    expect(controlerDecision(avisee, "Confirmé par SOLREM", "Refusé", "").ok).toBe(false);
    expect(controlerDecision(avisee, "Confirmé par SOLREM", "Validé", "")).toEqual({ ok: true, decision: "Validé", mentions: [] });
    expect(controlerDecision(situation("a", { avis: "Favorable", bonAPayer: "Validé" }), "Confirmé par SOLREM", "Refusé", "erreur de poste").ok).toBe(false);
  });

  it("ajoute une ligne datée et signée à l'historique", () => {
    const h = ajouterHistorique("", "2026-12-09", "SOLREM", "Dépôt  de la situation");
    expect(h).toBe("09/12/2026 · SOLREM · Dépôt de la situation");
    expect(ajouterHistorique(h, "2026-12-10", "CDL", "Avis favorable").split("\n")).toHaveLength(2);
  });
});
