import { describe, expect, it } from "vitest";
import { construireVueEnsemble, etatRejetActuel } from "./vue-ensemble";
import { versPrelevement, versResultat, type Prelevement } from "./airtable/mesures-regles";
import type { DonneesMesures } from "./airtable/mesures";
import { PRELEVEMENTS_FIELDS as P, RESULTATS_FIELDS as R } from "./airtable/constants";

const prel = (id: string, date: string, point: string, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: `R-${date}`, debitM3h: 25, volume24h: null, observations: "", valide: true, devenir: "À confirmer", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});

const donnees: DonneesMesures = {
  prelevements: [
    prel("s23", "2026-11-23", "Sortie résine (eaux traitées)", { devenir: "Recirculé vers le bassin", debitM3h: 20 }),
    prel("s25", "2026-11-25", "Sortie résine (eaux traitées)"),
    prel("e25", "2026-11-25", "Bassin (eaux brutes)"),
    prel("s26", "2026-11-26", "Sortie résine (eaux traitées)", { valide: false }),
    prel("lpl", "2026-06-01", "Sortie décanteur (avant unité de finition)", { volume24h: 47.91 }),
  ],
  resultats: [
    res("s23", "cu", 0.03), res("s23", "ph", 9.4),
    res("s25", "cu", 0.0362), res("s25", "zn", 0.045), res("s25", "cd", null, 0.0004), res("s25", "ph", 7.2),
    res("e25", "cu", 0.09), res("e25", "zn", 0.3), res("e25", "cd", 0.002),
    res("s26", "cu", 0.5),
  ],
  parametres: [
    { id: "cu", nom: "Cuivre", symbole: "Cu", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "cd", nom: "Cadmium", symbole: "Cd", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "ph", nom: "pH", symbole: "pH", unite: "unité pH", famille: "Physico-chimie", suiviArrete: true },
    { id: "dco", nom: "DCO", symbole: "DCO", unite: "mg/L", famille: "Physico-chimie", suiviArrete: true },
  ],
  seuils: [
    { parametreId: "cu", referentiel: "VLE au 01/01/2027", seuil: { concMax: 0.011, concMin: null, fluxMax: 11, unite: "mg/L", source: "AP", statut: "" } },
    { parametreId: "cu", referentiel: "VLE en vigueur", seuil: { concMax: 0.25, concMin: null, fluxMax: 253, unite: "mg/L", source: "AP", statut: "" } },
    { parametreId: "zn", referentiel: "VLE au 01/01/2027", seuil: { concMax: 0.085, concMin: null, fluxMax: 86, unite: "mg/L", source: "AP", statut: "" } },
    { parametreId: "cd", referentiel: "VLE au 01/01/2027", seuil: { concMax: 0.001, concMin: null, fluxMax: 1, unite: "mg/L", source: "AP", statut: "" } },
    { parametreId: "ph", referentiel: "VLE au 01/01/2027", seuil: { concMax: 8.5, concMin: 5.5, fluxMax: null, unite: "unité pH", source: "", statut: "" } },
    { parametreId: "dco", referentiel: "VLE au 01/01/2027", seuil: { concMax: 125, concMin: null, fluxMax: 126500, unite: "mg/L", source: "AP", statut: "" } },
  ],
  journal: [],
};

describe("vue d'ensemble", () => {
  const v = construireVueEnsemble(donnees, "VLE au 01/01/2027", false);

  it("retient la dernière analyse validée des eaux traitées du rejet 2", () => {
    expect(v.analyse?.id).toBe("s25");
    expect(v.nonValides).toBe(1);
  });

  it("double contrôle concentration et flux (600 m³/j)", () => {
    expect(v.volume).toEqual({ m3: 600, methode: "debit_x_24h" });
    const cu = v.lignes.find((l) => l.parametre.id === "cu")!;
    expect(cu.etatConcentration).toBe("non_conforme");
    expect(cu.etatFlux).toBe("non_conforme");
    const zn = v.lignes.find((l) => l.parametre.id === "zn")!;
    expect([zn.etatConcentration, zn.etatFlux]).toEqual(["conforme", "conforme"]);
    const ph = v.lignes.find((l) => l.parametre.id === "ph")!;
    expect(ph.etatFlux).toBe("sans_seuil");
    expect(ph.flux).toBeNull();
  });

  it("ordre d'affichage : pH d'abord", () => {
    expect(v.lignes.map((l) => l.parametre.id)).toEqual(["ph", "cu", "zn", "cd"]);
  });

  it("liste les paramètres de l'arrêté non analysés", () => {
    expect(v.nonAnalyses).toEqual(["DCO"]);
  });

  it("débit max conseillé sur le paramètre limitant", () => {
    expect(v.debitMax?.parametre).toBe("Cuivre");
    expect(v.debitMax?.m3h).toBeCloseTo(12.66, 1);
  });

  it("abattement entrée → sortie du même jour, minorant si sortie < LQ", () => {
    const cd = v.abattements.find((a) => a.parametre === "Cadmium");
    expect(cd?.valeur.minorant).toBe(true);
    expect(cd?.valeur.pourcent).toBeCloseTo(80, 5);
  });

  it("séries Cu et pH, eaux recirculées repérées", () => {
    expect(v.seriesCuivre.map((p) => [p.libelle, p.recircule])).toEqual([["23/11", true], ["25/11", false]]);
  });

  it("aperçu des non validés pour l'administratrice", () => {
    expect(construireVueEnsemble(donnees, "VLE au 01/01/2027", true).analyse?.id).toBe("s26");
  });

  it("eaux recirculées : ni conformité, ni flux rejeté, ni débit conseillé", () => {
    const d2 = { ...donnees, prelevements: donnees.prelevements.filter((p) => !["s25", "s26"].includes(p.id)) };
    const v2 = construireVueEnsemble(d2, "VLE au 01/01/2027", false);
    expect(v2.recircule).toBe(true);
    expect(v2.lignes.find((l) => l.parametre.id === "cu")?.etatFlux).toBe("pas_de_rejet");
    expect(v2.lignes.every((l) => !["conforme", "non_conforme", "non_interpretable"].includes(l.etatConcentration))).toBe(true);
    expect(v2.debitMax).toBeNull();
  });
});

describe("conversion Airtable", () => {
  it("prélèvement : sélections et case à cocher", () => {
    const p = versPrelevement("rec1", { [P.DATE]: "2026-11-25", [P.REJET]: "Rejet 2", [P.DEVENIR]: "Recirculé vers le bassin", [P.VALIDE_CDL]: true });
    expect(p?.devenir).toBe("Recirculé vers le bassin");
    expect(p?.valide).toBe(true);
    expect(versPrelevement("rec2", {})).toBeNull();
  });
  it("résultat : µg/L converti en mg/L, < LQ conservé", () => {
    const r = versResultat("rec3", { [R.PRELEVEMENT]: ["p"], [R.PARAMETRE]: ["cu"], [R.UNITE]: "µg/L", [R.INFERIEUR_LQ]: true, [R.LQ]: 0.4 });
    expect(r?.mesure).toMatchObject({ valeur: null, inferieurLQ: true, unite: "mg/L" });
    expect(r?.mesure.lq).toBeCloseTo(0.0004);
  });
});

describe("état du rejet selon la dernière indication", () => {
  const analyse = { date: "2026-12-03", devenir: "Rejeté au milieu" as const };
  it("prend le relevé de passage le plus récent (date puis heure)", () => {
    const e = etatRejetActuel(
      [
        { date: "2026-12-15", heure: "14:00", etat: "Rejet ouvert" },
        { date: "2026-12-17", heure: "09:50", etat: "Pas de rejet" },
        { date: "2026-12-17", heure: "08:00", etat: "Recirculation" },
      ],
      analyse,
    );
    expect(e).toEqual({ libelle: "Fermé", precision: "pas de rejet", source: "releve", date: "2026-12-17", heure: "09:50" });
  });
  it("garde la dernière analyse si elle est postérieure au dernier relevé", () => {
    const e = etatRejetActuel([{ date: "2026-12-01", heure: "10:00", etat: "Pas de rejet" }], analyse);
    expect(e?.source).toBe("analyse");
    expect(e?.libelle).toBe("Ouvert");
  });
  it("sans relevé : devenir de l'analyse, « À confirmer » s'il n'est pas renseigné", () => {
    expect(etatRejetActuel(undefined, { date: "2026-12-03", devenir: "Recirculé vers le bassin" })?.libelle).toBe("Recirculation");
    expect(etatRejetActuel([], { date: "2026-12-03", devenir: "" as never })?.libelle).toBe("À confirmer");
    expect(etatRejetActuel([], null)).toBeNull();
  });
});
