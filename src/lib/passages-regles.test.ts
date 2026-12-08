import { describe, expect, it } from "vitest";
import {
  grilleMois,
  intervenantsPossibles,
  intervenantsPour,
  libellePassage,
  organisationCourte,
  peutAnnuler,
  maintenantParis,
  moisDepuisParametre,
  moisVoisin,
  prochainPassage,
  statutAffiche,
  validerPlanification,
  versPassage,
  type Passage,
} from "./passages-regles";
import { PASSAGES_FIELDS as F } from "./airtable/constants";
import type { Utilisateur } from "./airtable/utilisateurs-regles";

const p = (id: string, date: string, extra: Partial<Passage> = {}): Passage => ({
  id, date, creneau: "Matin", intervenantIds: ["u1"], motif: "Point sur site", statut: "Prévu", imprevu: false, releveIds: [], observations: "", ...extra,
});
const midi = { date: "2026-12-10", heure: 12 };

describe("statut affiché", () => {
  it("prévu dans le futur ou aujourd'hui avant 18 h", () => {
    expect(statutAffiche(p("a", "2026-12-11"), midi)).toBe("Prévu");
    expect(statutAffiche(p("a", "2026-12-10"), midi)).toBe("Prévu");
  });
  it("non réalisé après 18 h le jour même, ou les jours suivants", () => {
    expect(statutAffiche(p("a", "2026-12-10"), { date: "2026-12-10", heure: 18 })).toBe("Non réalisé");
    expect(statutAffiche(p("a", "2026-12-09"), midi)).toBe("Non réalisé");
  });
  it("une saisie rattachée vaut réalisation ; annulé reste annulé", () => {
    expect(statutAffiche(p("a", "2026-12-09", { releveIds: ["r1"] }), midi)).toBe("Réalisé");
    expect(statutAffiche(p("a", "2026-12-09", { statut: "Annulé" }), midi)).toBe("Annulé");
  });
});

describe("prochain passage", () => {
  it("le plus proche encore prévu, matin avant après-midi", () => {
    const liste = [p("tard", "2026-12-12"), p("pm", "2026-12-11", { creneau: "Après-midi" }), p("am", "2026-12-11"), p("passe", "2026-12-08"), p("annule", "2026-12-10", { statut: "Annulé" })];
    expect(prochainPassage(liste, midi)?.id).toBe("am");
    expect(prochainPassage([], midi)).toBeNull();
  });
});

describe("planification", () => {
  const ok = { date: "2026-12-15", creneau: "Matin", motif: "Prélèvement laboratoire", intervenant: "u1", observations: " RAS " };
  it("accepte une saisie complète", () => {
    expect(validerPlanification(ok, ["u1"], "2026-12-10")).toEqual({
      ok: true,
      valeur: { date: "2026-12-15", creneau: "Matin", motif: "Prélèvement laboratoire", intervenantId: "u1", observations: "RAS" },
    });
  });
  it("refuse date passée, date impossible, au-delà d'un an", () => {
    expect(validerPlanification({ ...ok, date: "2026-12-09" }, ["u1"], "2026-12-10").ok).toBe(false);
    expect(validerPlanification({ ...ok, date: "2026-02-30" }, ["u1"], "2026-12-10").ok).toBe(false);
    expect(validerPlanification({ ...ok, date: "2028-01-01" }, ["u1"], "2026-12-10").ok).toBe(false);
  });
  it("refuse valeurs hors liste et intervenant non autorisé", () => {
    expect(validerPlanification({ ...ok, creneau: "Nuit" }, ["u1"], "2026-12-10").ok).toBe(false);
    expect(validerPlanification({ ...ok, motif: "Autre" }, ["u1"], "2026-12-10").ok).toBe(false);
    expect(validerPlanification({ ...ok, intervenant: "u9" }, ["u1"], "2026-12-10").ok).toBe(false);
  });
});

describe("intervenants", () => {
  const u = (id: string, role: Utilisateur["role"], actif = true): Utilisateur => ({ id, nom: id, email: `${id}@x`, organisation: "", role, actif, finAcces: null });
  it("prestataires et administratrice actifs seulement", () => {
    expect(intervenantsPossibles([u("b", "prestataire"), u("a", "admin"), u("c", "pilotage"), u("d", "prestataire", false)]).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("pilotage : planifie et annule pour le personnel PENA seulement", () => {
    const pena = { ...u("p", "prestataire"), organisation: "PENA Métaux" };
    const solrem = { ...u("s", "prestataire"), organisation: "SOLREM" };
    const tous = [pena, solrem, u("a", "admin")];
    expect(intervenantsPour("pilotage", tous).map((x) => x.id)).toEqual(["p"]);
    expect(intervenantsPour("prestataire", tous).map((x) => x.id)).toEqual(["a", "p", "s"]);
    expect(peutAnnuler("pilotage", { intervenantIds: ["p"] }, tous)).toBe(true);
    expect(peutAnnuler("pilotage", { intervenantIds: ["s"] }, tous)).toBe(false);
    expect(peutAnnuler("pilotage", { intervenantIds: [] }, tous)).toBe(false);
    expect(peutAnnuler("admin", { intervenantIds: ["s"] }, tous)).toBe(true);
    expect(organisationCourte("PENA Métaux")).toBe("PENA");
    expect(organisationCourte("SOLREM")).toBe("SOLREM");
  });
});

describe("divers", () => {
  it("conversion Airtable", () => {
    expect(versPassage("r", { [F.DATE]: "2026-12-15", [F.STATUT]: "Réalisé", [F.CRENEAU]: "Matin" })).toMatchObject({ statut: "Réalisé", creneau: "Matin" });
    expect(versPassage("r", { [F.DATE]: "2026-12-15" })?.statut).toBe("Prévu");
    expect(versPassage("r", {})).toBeNull();
  });
  it("libellé repéré par la date", () => {
    expect(libellePassage({ date: "2026-12-10", creneau: "Matin", motif: "Point sur site" })).toBe("10/12 matin · Point sur site");
  });
  it("heure de Paris", () => {
    expect(maintenantParis(new Date("2026-12-10T17:30:00Z"))).toEqual({ date: "2026-12-10", heure: 18 });
    expect(maintenantParis(new Date("2026-12-10T23:30:00Z")).date).toBe("2026-12-11");
  });
  it("grille de décembre 2026 : commence le lundi 30/11", () => {
    const g = grilleMois(2026, 12);
    expect(g[0][0]).toEqual({ date: "2026-11-30", jour: 30, dansLeMois: false });
    expect(g.at(-1)!.at(-1)!.date).toBe("2027-01-03");
  });
  it("navigation entre mois", () => {
    expect(moisDepuisParametre("2027-01", "2026-12-10")).toEqual({ annee: 2027, mois: 1 });
    expect(moisDepuisParametre("n'importe", "2026-12-10")).toEqual({ annee: 2026, mois: 12 });
    expect(moisVoisin(2026, 12, 1)).toBe("2027-01");
    expect(moisVoisin(2027, 1, -1)).toBe("2026-12");
  });
});
