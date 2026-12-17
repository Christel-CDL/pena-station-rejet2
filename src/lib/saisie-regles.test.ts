import { describe, expect, it } from "vitest";
import {
  alertesTerrain,
  creneauDepuisHeure,
  etatPrecedent,
  heureParis,
  indexPrecedent,
  lireNombre,
  organismeDepuis,
  passagesOuverts,
  passagesSaisissables,
  texteCompteRendu,
  validerSaisie,
} from "./saisie-regles";
import type { Passage } from "./passages-regles";

const p = (id: string, date: string, extra: Partial<Passage> = {}): Passage => ({
  id, date, creneau: "Matin", intervenantIds: ["u1"], motif: "Point sur site", statut: "Prévu", imprevu: false, releveIds: [], observations: "", ...extra,
});
const AUJ = "2026-12-10";
const base = { date: AUJ, heure: "09:30", etat: "Rejet ouvert", passage: "a", phSortie: "7,2", voyantBoues: "Vert", voyantHc: "Non relevé", compteRendu: "Mesures in situ, rien à signaler." };
const ctx = { aujourdhui: AUJ, ouverts: [p("a", AUJ), p("b", "2026-12-08")], releves: [{ date: "2026-12-05", index: 1200 }] };

describe("nombres saisis", () => {
  it("virgule ou point, vide, texte", () => {
    expect(lireNombre("7,2")).toBe(7.2);
    expect(lireNombre(" 12 345.5 ")).toBe(12345.5);
    expect(lireNombre("")).toBeNull();
    expect(lireNombre("7,2,1")).toBeNaN();
    expect(lireNombre("abc")).toBeNaN();
  });
});

describe("passages auxquels rattacher la saisie", () => {
  const liste = [
    p("auj", AUJ),
    p("hier", "2026-12-09"),
    p("vieux", "2026-12-01"),
    p("futur", "2026-12-11"),
    p("fait", AUJ, { releveIds: ["r"] }),
    p("annule", AUJ, { statut: "Annulé" }),
    p("autre", AUJ, { intervenantIds: ["u2"] }),
  ];
  it("prévus, sans relevé, 7 derniers jours, à son nom", () => {
    expect(passagesOuverts(liste, AUJ, "u1", false).map((x) => x.id)).toEqual(["auj", "hier"]);
  });
  it("l'administratrice voit ceux des autres", () => {
    expect(passagesOuverts(liste, AUJ, "admin", true).map((x) => x.id).sort()).toEqual(["auj", "autre", "hier"]);
  });
});

describe("validation", () => {
  it("accepte une saisie complète", () => {
    const v = validerSaisie({ ...base, index: "1250", echantillons: "on", observations: " RAS " }, ctx);
    expect(v).toEqual({
      ok: true,
      valeur: {
        date: AUJ, heure: "09:30", etat: "Rejet ouvert", passageId: "a", motifImprevu: null, mesures: { phSortie: 7.2, index: 1250 },
        voyants: { voyantBoues: "Vert", voyantHc: null },
        echantillons: true, refEchantillons: "", observations: "RAS", panne: false, actions: [], compteRendu: "Mesures in situ, rien à signaler.", intervenantId: null,
      },
    });
  });
  it("passage imprévu : motif obligatoire", () => {
    expect(validerSaisie({ ...base, passage: "imprevu" }, ctx).ok).toBe(false);
    const v = validerSaisie({ ...base, passage: "imprevu", motif: "Entretien / intervention" }, ctx);
    expect(v.ok && v.valeur.passageId === null && v.valeur.motifImprevu).toBe("Entretien / intervention");
  });
  it("refuse passage inconnu, date différente de celle du passage", () => {
    expect(validerSaisie({ ...base, passage: "zzz" }, ctx).ok).toBe(false);
    const v = validerSaisie({ ...base, passage: "b" }, ctx);
    expect(!v.ok && v.erreurs.map((e) => e.champ)).toEqual(["date"]);
  });
  it("refuse futur, plus de 7 jours, heure invalide, état absent", () => {
    expect(validerSaisie({ ...base, date: "2026-12-11" }, ctx).ok).toBe(false);
    expect(validerSaisie({ ...base, date: "2026-12-02", passage: "imprevu", motif: "Point sur site" }, ctx).ok).toBe(false);
    expect(validerSaisie({ ...base, date: "2026-12-03", passage: "imprevu", motif: "Point sur site" }, ctx).ok).toBe(true);
    expect(validerSaisie({ ...base, heure: "25:00" }, ctx).ok).toBe(false);
    expect(validerSaisie({ ...base, etat: "" }, ctx).ok).toBe(false);
    expect(validerSaisie({ ...base, etat: "Pas de rejet" }, ctx).ok).toBe(true);
  });
  it("bornes physiques et texte non numérique", () => {
    const v = validerSaisie({ ...base, phEntree: "15", debit: "abc" }, ctx);
    expect(!v.ok && v.erreurs.map((e) => e.champ)).toEqual(["phEntree", "debit"]);
  });
  it("index compteur jamais en baisse", () => {
    expect(validerSaisie({ ...base, index: "1199" }, ctx).ok).toBe(false);
    expect(validerSaisie({ ...base, index: "1200" }, ctx).ok).toBe(true);
  });
  it("compte rendu du passage obligatoire (17/12/2026), actions cochées filtrées", () => {
    const v = validerSaisie({ date: AUJ, heure: "09:30", etat: "Recirculation", passage: "a", voyantBoues: "Non relevé", voyantHc: "Non relevé" }, ctx);
    expect(!v.ok && v.erreurs.map((e) => e.champ)).toEqual(["compteRendu"]);
    expect(validerSaisie({ ...base, compteRendu: "RAS" }, ctx).ok).toBe(false);
    const ok = validerSaisie({ ...base, actions: "Mesures in situ|Inventée|Autre" }, ctx);
    expect(ok.ok && ok.valeur.actions).toEqual(["Mesures in situ", "Autre"]);
    expect(texteCompteRendu(["Mesures in situ"], "Pompe à l'arrêt, bassin bas.")).toBe("Actions : Mesures in situ.\nPompe à l'arrêt, bassin bas.");
    expect(texteCompteRendu([], "Pompe à l'arrêt.")).toBe("Pompe à l'arrêt.");
  });
  it("voyants d'alarme : choix obligatoire, vert, rouge ou non relevé (jamais supposé)", () => {
    const sans = validerSaisie({ ...base, voyantBoues: "", voyantHc: "" }, ctx);
    expect(!sans.ok && sans.erreurs.map((e) => e.champ)).toEqual(["voyantBoues", "voyantHc"]);
    expect(validerSaisie({ ...base, voyantBoues: "Orange" }, ctx).ok).toBe(false);
    const v = validerSaisie({ ...base, voyantBoues: "Rouge", voyantHc: "Vert" }, ctx);
    expect(v.ok && v.valeur.voyants).toEqual({ voyantBoues: "Rouge", voyantHc: "Vert" });
    // Voyants relevés et compte rendu, sans mesure : saisie acceptée.
    const seul = validerSaisie({ date: AUJ, heure: "09:30", etat: "Pas de rejet", passage: "a", voyantBoues: "Vert", voyantHc: "Vert", compteRendu: "Voyants relevés, pompe à l'arrêt." }, ctx);
    expect(seul.ok).toBe(true);
  });
  it("pluie au pluviomètre : saisie manuelle bornée", () => {
    const v = validerSaisie({ ...base, pluie: "12,5" }, ctx);
    expect(v.ok && v.valeur.mesures.pluie).toBe(12.5);
    expect(validerSaisie({ ...base, pluie: "-1" }, ctx).ok).toBe(false);
  });
});

describe("contrôles terrain", () => {
  it("pH sortie hors plage", () => {
    expect(alertesTerrain(7, "Rejet ouvert")).toEqual([]);
    expect(alertesTerrain(5.5, "Rejet ouvert")).toEqual([]);
    expect(alertesTerrain(9, "Rejet ouvert")[0]).toMatch(/passer en recirculation/);
    expect(alertesTerrain(4, "Recirculation")[0]).toMatch(/maintenir la recirculation/);
    expect(alertesTerrain(9, "Pas de rejet")[0]).toMatch(/ne pas ouvrir le rejet/);
    expect(alertesTerrain(null, "Rejet ouvert")).toEqual([]);
  });
});

describe("divers", () => {
  it("index précédent à la date de saisie", () => {
    const r = [{ date: "2026-12-01", index: 100 }, { date: "2026-12-05", index: 150 }, { date: "2026-12-12", index: 300 }, { date: "2026-12-06", index: null }];
    expect(indexPrecedent(r, "2026-12-10")).toEqual({ date: "2026-12-05", index: 150 });
    expect(indexPrecedent(r, "2026-11-30")).toBeNull();
  });
  it("créneau, organisme, heure de Paris", () => {
    expect(creneauDepuisHeure("12:59")).toBe("Matin");
    expect(creneauDepuisHeure("13:00")).toBe("Après-midi");
    expect(organismeDepuis("SOLREM")).toBe("SOLREM");
    expect(organismeDepuis("CDL Expertises")).toBe("CDL Expertises");
    expect(organismeDepuis("Autre")).toBeNull();
    expect(heureParis(new Date("2026-12-10T08:05:00Z"))).toBe("09:05");
  });
});

describe("saisie par le pilotage (fiche de terrain du personnel PENA)", () => {
  const liste = [p("pena", AUJ, { intervenantIds: ["pena1"] }), p("solrem", AUJ, { intervenantIds: ["sol1"] }), p("vide", AUJ, { intervenantIds: [] })];
  it("le pilotage voit les passages SOLREM et PENA ; le prestataire, les siens", () => {
    expect(passagesSaisissables(liste, AUJ, { id: "pil", role: "pilotage" }, false).map((x) => x.id).sort()).toEqual(["pena", "solrem", "vide"]);
    expect(passagesSaisissables(liste, AUJ, { id: "sol1", role: "prestataire" }, false).map((x) => x.id)).toEqual(["solrem"]);
  });
  it("passage prévu : l'intervenant est celui du passage", () => {
    const v = validerSaisie({ ...base, passage: "pena" }, { ...ctx, ouverts: [liste[0]], pourAutrui: { intervenantIds: ["pena1"] } });
    expect(v.ok && v.valeur.intervenantId).toBe("pena1");
  });
  it("passage imprévu : intervenant obligatoire et autorisé", () => {
    const c = { ...ctx, pourAutrui: { intervenantIds: ["pena1"] } };
    const imprevu = { ...base, passage: "imprevu", motif: "Point sur site" };
    expect(validerSaisie(imprevu, c).ok).toBe(false);
    expect(validerSaisie({ ...imprevu, intervenant: "sol1" }, c).ok).toBe(false);
    const v = validerSaisie({ ...imprevu, intervenant: "pena1" }, c);
    expect(v.ok && v.valeur.intervenantId).toBe("pena1");
  });
  it("sans saisie pour autrui, pas d'intervenant", () => {
    const v = validerSaisie({ ...base, passage: "imprevu", motif: "Point sur site", intervenant: "pena1" }, ctx);
    expect(v.ok && v.valeur.intervenantId).toBeNull();
  });
});

describe("panne signalée", () => {
  it("exige une description en observation", () => {
    expect(validerSaisie({ ...base, panne: "on" }, ctx).ok).toBe(false);
    const v = validerSaisie({ ...base, panne: "on", observations: "Pompe 2 à l'arrêt" }, ctx);
    expect(v.ok && v.valeur.panne).toBe(true);
  });
});

describe("état du rejet au relevé précédent", () => {
  const r = (date: string, heure: string, etat: string) => ({ date, heure, index: null, etat });
  const releves = [r("2026-12-08", "10:00", "Rejet ouvert"), r("2026-12-10", "08:00", "Recirculation"), r("2026-12-10", "15:00", "Rejet ouvert"), r("2026-12-09", "09:00", "")];
  it("dernier relevé strictement antérieur, état renseigné", () => {
    expect(etatPrecedent(releves, "2026-12-10", "09:30")).toBe("Recirculation");
    expect(etatPrecedent(releves, "2026-12-09", "12:00")).toBe("Rejet ouvert");
    expect(etatPrecedent(releves, "2026-12-01", "12:00")).toBeNull();
  });
});
