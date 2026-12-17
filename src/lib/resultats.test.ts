import { describe, expect, it } from "vitest";
import {
  celluleCsv,
  construireResultats,
  debutPeriode,
  echelleHaute,
  libelleDevenir,
  periodeDepuis,
  peutChangerDevenir,
  reperesCellule,
  sourceDepuis,
  uniteColonne,
  valeurCellule,
} from "./resultats";
import type { DonneesMesures } from "./airtable/mesures";
import type { Prelevement } from "./airtable/mesures-regles";
import type { Releve } from "./airtable/releves-regles";
import { versReleve } from "./airtable/releves-regles";
import { RELEVES_FIELDS as RF } from "./airtable/constants";

const S = "Sortie résine (eaux traitées)";
const prel = (id: string, date: string, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point: S, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: `R-${id}`, debitM3h: 20, volume24h: null, observations: "", valide: true, devenir: "Recirculé vers le bassin", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null, rapportee = "") => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: parametreId === "ph" ? "unité pH" : "mg/L", valeurRapportee: rapportee },
});
const seuil = (parametreId: string, concMax: number, concMin: number | null = null) => ({
  parametreId, referentiel: "VLE au 01/01/2027" as const, seuil: { concMax, concMin, fluxMax: null, unite: "mg/L", source: "AP", statut: "" },
});

const d: DonneesMesures = {
  prelevements: [
    prel("a", "2026-11-19"), prel("b", "2026-11-19"), prel("c", "2026-11-25", { devenir: "À confirmer" }),
    prel("nv", "2026-11-26", { valide: false }),
    prel("entree", "2026-11-25", { point: "Bassin (eaux brutes)" }),
    prel("r3", "2026-11-25", { rejet: "Rejet 3" }),
    prel("vieux", "2026-10-01"),
  ],
  resultats: [
    res("a", "zn", 0.12, null, "0,12 ▲"), res("a", "ph", 10.3),
    res("b", "zn", 0.08), res("b", "cd", null, 0.01),
    res("c", "zn", 0.045), res("c", "cd", null, 0.0004), res("c", "ph", 7.2, null, "7,2 #"), res("c", "cond", 203),
    res("nv", "zn", 0.5), res("entree", "zn", 0.3), res("r3", "zn", 9), res("vieux", "zn", 0.2),
  ],
  parametres: [
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "cd", nom: "Cadmium", symbole: "Cd", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "ph", nom: "pH", symbole: "pH", unite: "unité pH", famille: "Physico-chimie", suiviArrete: true },
    { id: "cond", nom: "Conductivité", symbole: "", unite: "µS/cm", famille: "Physico-chimie", suiviArrete: false },
  ],
  seuils: [seuil("zn", 0.085), seuil("cd", 0.001), seuil("ph", 8.5, 5.5)],
  journal: [],
};
const releve = (id: string, date: string, valide: boolean): Releve => ({
  id, date, heure: "09:00", etat: "Recirculation", phEntree: null, phSortie: 7, tempEntree: null, tempSortie: null, condEntree: null, condSortie: null,
  turbEntree: null, turbSortie: null, debit: 20, hauteur: null, pluie: null, voyantBoues: null, voyantHc: null, index: null, volumeJour: null, auteur: "", observations: "", compteRendu: "", valide, retenu: valide,
});
const releves = [releve("v1", "2026-11-20", true), releve("v2", "2026-12-08", false)];

describe("résultats : référence avant finition", () => {
  const dec: DonneesMesures = {
    ...d,
    prelevements: [
      ...d.prelevements,
      prel("dec", "2026-01-13", { point: "Sortie décanteur (avant unité de finition)", devenir: "", laboratoire: "LPL" }),
      prel("dec2025", "2025-11-01", { point: "Sortie décanteur (avant unité de finition)", devenir: "" }),
      prel("sans", "2025-06-11", { point: "Rejet 2 sans traitement (avant décanteur)", devenir: "" }),
    ],
    resultats: [...d.resultats, res("dec", "zn", 0.3), res("dec", "cd", 0.002), res("dec2025", "zn", 1), res("sans", "zn", 2)],
  };
  const r = construireResultats(dec, [], "VLE au 01/01/2027", false, "tout", "2026-12-08");
  it("sortie du décanteur de 2026 reprise en tête, datée seule (pas de « déc. »), jugée comme un rejet", () => {
    expect(r.lignes.map((l) => l.libelle)).toEqual(["13/01", "01/10", "19/11 n°1", "19/11 n°2", "25/11"]);
    expect(r.lignes.map((l) => l.avantFinition)).toEqual([true, false, false, false, false]);
    const zn = r.series.find((s) => s.parametre.id === "zn")!;
    expect(zn.points.map((p) => p.avantFinition)).toEqual([true, false, false, false, false]);
    expect(r.lignes[0].cellules.get("zn")?.etat).toBe("non_conforme");
  });
  it("mêmes abscisses pour toutes les courbes ; aucune valeur quand le paramètre n'est pas analysé", () => {
    for (const s of r.series) expect(s.points.map((p) => p.libelle)).toEqual(r.lignes.map((l) => l.libelle));
    const cd = r.series.find((s) => s.parametre.id === "cd")!;
    const absents = cd.points.filter((p, i) => !r.lignes[i].cellules.has("cd"));
    expect(absents.length).toBeGreaterThan(0);
    expect(absents.every((p) => p.mesure === null)).toBe(true);
  });
  it("période courte : la référence sort de la période comme les autres", () => {
    const m = construireResultats(dec, [], "VLE au 01/01/2027", false, "30j", "2026-12-08");
    expect(m.lignes.some((l) => l.avantFinition)).toBe(false);
  });
});

describe("résultats", () => {
  const r = construireResultats(d, releves, "VLE au 01/01/2027", false, "tout", "2026-12-08");

  it("eaux traitées du rejet 2, validées seulement, triées par date", () => {
    expect(r.lignes.map((l) => l.libelle)).toEqual(["01/10", "19/11 n°1", "19/11 n°2", "25/11"]);
    expect(r.nonValides).toBe(1);
  });

  it("tableau complet : tous les paramètres de l'arrêté, analysés ou non, sommes après les métaux", () => {
    const avecHg: DonneesMesures = { ...d, parametres: [...d.parametres, { id: "hg", nom: "Mercure", symbole: "Hg", unite: "mg/L", famille: "Métaux", suiviArrete: true }, { id: "pfos", nom: "PFOS", symbole: "PFOS", unite: "µg/L", famille: "Organiques", suiviArrete: true }] };
    const t = construireResultats(avecHg, releves, "VLE au 01/01/2027", false, "tout", "2026-12-08");
    expect(t.colonnes.map((p) => p.id)).toEqual(["ph", "cond", "zn", "cd", "hg", "metaux-totaux", "metaux-totaux-2", "pfos"]);
    expect([...t.nonAnalyses]).toEqual(["hg", "pfos"]);
    const somme = t.lignes[3].cellules.get("metaux-totaux")!;
    expect(somme.mesure.inferieurLQ).toBe(true); // Cd < LQ compté à sa LQ : majorant
    expect(somme.manquants).toContain("Pb");
  });

  it("eaux recirculées : pas de conformité jugée, réserves conservées", () => {
    const a = r.lignes[1].cellules;
    expect(a.get("zn")?.etat).toBe("pas_de_rejet");
    expect(a.get("zn")?.reserves).toEqual(["accréditation retirée"]);
    expect(a.get("ph")?.etat).toBe("pas_de_rejet");
    expect(r.lignes[2].cellules.get("cd")?.etat).toBe("pas_de_rejet");
  });

  it("rejet au milieu ou à confirmer : dépassement, < LQ conforme ou non interprétable", () => {
    const d2: DonneesMesures = { ...d, prelevements: d.prelevements.map((p) => (p.id === "a" || p.id === "b" ? { ...p, devenir: "Rejeté au milieu" as const } : p)) };
    const r2 = construireResultats(d2, releves, "VLE au 01/01/2027", false, "tout", "2026-12-08");
    expect(r2.lignes[1].cellules.get("zn")?.etat).toBe("non_conforme");
    expect(r2.lignes[1].cellules.get("ph")?.etat).toBe("non_conforme");
    expect(r2.lignes[2].cellules.get("cd")?.etat).toBe("non_interpretable"); // LQ 10 µg/L > VLE 1 µg/L
    expect(r.lignes[3].cellules.get("cd")?.etat).toBe("conforme"); // 25/11 à confirmer : jugé
    expect(r.lignes[3].cellules.get("cond")?.etat).toBe("sans_seuil");
  });

  it("courbes : pH, conductivité, DCO, MES, métaux totaux puis métaux SOLREM ; eaux recirculées signalées", () => {
    expect(r.series.map((s) => s.parametre.id)).toEqual(["ph", "cond", "metaux-totaux", "zn", "cd", "metaux-totaux-2"]);
    expect(r.colonnesTracees.map((p) => p.id)).toEqual(["ph", "cond", "metaux-totaux", "zn", "cd", "metaux-totaux-2"]);
    const zn = r.series.find((s) => s.parametre.id === "zn")!;
    expect(zn.points.map((p) => p.recircule)).toEqual([true, true, true, false]);
  });

  it("période : libellés stables, relevés validés", () => {
    const m = construireResultats(d, releves, "VLE au 01/01/2027", false, "30j", "2026-12-08");
    expect(m.lignes.map((l) => l.libelle)).toEqual(["19/11 n°1", "19/11 n°2", "25/11"]);
    expect(m.releves.map((x) => x.id)).toEqual(["v1"]);
    expect(m.relevesNonValides).toBe(1);
    const apercu = construireResultats(d, releves, "VLE au 01/01/2027", true, "mois", "2026-12-08");
    expect(apercu.lignes).toEqual([]);
    expect(apercu.releves.map((x) => x.id)).toEqual(["v2"]);
  });

  it("sans seuil dans le référentiel : courbes des paramètres principaux quand même", () => {
    const v = construireResultats(d, [], "VLE en vigueur", false, "tout", "2026-12-08");
    expect(v.series.map((s) => s.parametre.id)).toEqual(["ph", "cond", "metaux-totaux", "zn", "cd", "metaux-totaux-2"]);
    expect(v.series.filter((s) => !s.parametre.id.startsWith("metaux-totaux")).every((s) => s.seuil === null)).toBe(true);
  });

  it("autre paramètre : proposé au choix, tracé seulement s'il est choisi", () => {
    const d3: DonneesMesures = {
      ...d,
      parametres: [...d.parametres, { id: "hc", nom: "Hydrocarbures totaux", symbole: "HCT", unite: "mg/L", famille: "Physico-chimie", suiviArrete: true }],
      resultats: [...d.resultats, res("c", "hc", 0.5)],
    };
    const sans = construireResultats(d3, [], "VLE au 01/01/2027", false, "tout", "2026-12-08");
    expect(sans.autres.map((a) => [a.parametre.id, a.mesure])).toEqual([["hc", true]]);
    expect(sans.series.map((s) => s.parametre.id)).not.toContain("hc");
    const avec = construireResultats(d3, [], "VLE au 01/01/2027", false, "tout", "2026-12-08", "hc");
    expect(avec.series.at(-1)?.parametre.id).toBe("hc");
    expect(avec.autre?.nom).toBe("Hydrocarbures totaux");
    expect(construireResultats(d3, [], "VLE au 01/01/2027", false, "tout", "2026-12-08", "zn").autre).toBeNull();
  });
});

describe("affichage", () => {
  const nb = (n: number) => String(n).replace(".", ",");
  it("valeurs : métaux en µg/L, < LQ jamais 0", () => {
    expect(valeurCellule({ valeur: 0.045, inferieurLQ: false, lq: null, unite: "mg/L", valeurRapportee: "" }, true, nb)).toBe("45");
    expect(valeurCellule({ valeur: null, inferieurLQ: true, lq: 0.0004, unite: "mg/L", valeurRapportee: "" }, true, nb)).toBe("< 0,4");
    expect(valeurCellule({ valeur: null, inferieurLQ: true, lq: null, unite: "mg/L", valeurRapportee: "" }, false, nb)).toBe("< LQ");
    expect(valeurCellule({ valeur: 7.2, inferieurLQ: false, lq: null, unite: "unité pH", valeurRapportee: "" }, false, nb)).toBe("7,2");
  });
  it("repères ▲ # ⚠", () => {
    expect(reperesCellule({ mesure: {} as never, etat: "non_interpretable", reserves: ["accréditation retirée", "délai d'analyse dépassé"] })).toBe("▲ # ⚠");
    expect(reperesCellule({ mesure: {} as never, etat: "conforme", reserves: [] })).toBe("");
  });
  it("unités de colonne", () => {
    expect(uniteColonne({ id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true })).toBe("µg/L");
    expect(uniteColonne({ id: "ph", nom: "pH", symbole: "pH", unite: "unité pH", famille: "Physico-chimie", suiviArrete: true })).toBe("");
  });
  it("échelle des courbes", () => {
    expect(echelleHaute([120, 85])).toBe(200);
    expect(echelleHaute([45, 85])).toBe(100);
    expect(echelleHaute([11.1, 13])).toBe(20);
    expect(echelleHaute([])).toBe(1);
  });
});

describe("rejet au milieu", () => {
  it("libellés", () => {
    expect(libelleDevenir("Rejeté au milieu")).toBe("Oui");
    expect(libelleDevenir("Recirculé vers le bassin")).toBe("Non · recirculé");
    expect(libelleDevenir("")).toBe("Non renseigné");
  });
  it("SOLREM tant que non arrêté, administratrice toujours, lecture jamais", () => {
    expect(peutChangerDevenir("À confirmer", true, false)).toBe(true);
    expect(peutChangerDevenir("", true, false)).toBe(true);
    expect(peutChangerDevenir("Rejeté au milieu", true, false)).toBe(false);
    expect(peutChangerDevenir("Rejeté au milieu", true, true)).toBe(true);
    expect(peutChangerDevenir("À confirmer", false, false)).toBe(false);
  });
});

describe("divers", () => {
  it("filtres d'URL", () => {
    expect(periodeDepuis("30j")).toBe("30j");
    expect(periodeDepuis("autre")).toBe("tout");
    expect(sourceDepuis("insitu")).toBe("insitu");
    expect(sourceDepuis(undefined)).toBe("tout");
    expect(debutPeriode("mois", "2026-12-08")).toBe("2026-12-01");
    expect(debutPeriode("30j", "2026-12-08")).toBe("2026-11-09");
    expect(debutPeriode("tout", "2026-12-08")).toBeNull();
  });
  it("CSV : séparateur, guillemets, formules neutralisées", () => {
    expect(celluleCsv("a;b")).toBe('"a;b"');
    expect(celluleCsv('dit "x"')).toBe('"dit ""x"""');
    expect(celluleCsv('a "b";c')).toBe('"a ""b"";c"');
    expect(celluleCsv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(celluleCsv("-0,5")).toBe("-0,5");
  });
  it("conversion d'un relevé", () => {
    expect(versReleve("r", { [RF.DATE]: "2026-12-08", [RF.PH_SORTIE]: 7.1, [RF.VALIDE_CDL]: true })).toMatchObject({ date: "2026-12-08", phSortie: 7.1, phEntree: null, valide: true });
    expect(versReleve("r", {})).toBeNull();
  });
  it("relevé retenu : saisi dans l'app dès la saisie, saisie directe Airtable seulement validée (16/12/2026)", () => {
    const formulaire = { [RF.DATE]: "2026-12-15", [RF.ORIGINE]: { name: "Formulaire" } };
    expect(versReleve("a", formulaire)).toMatchObject({ valide: false, retenu: true });
    expect(versReleve("b", { [RF.DATE]: "2026-12-15", [RF.ORIGINE]: "Formulaire" })).toMatchObject({ retenu: true });
    expect(versReleve("c", { [RF.DATE]: "2026-12-15", [RF.ORIGINE]: { name: "Mail SOLREM" } })).toMatchObject({ retenu: false });
    expect(versReleve("d", { [RF.DATE]: "2026-12-15" })).toMatchObject({ retenu: false });
    expect(versReleve("e", { [RF.DATE]: "2026-12-15", [RF.ORIGINE]: { name: "Mail SOLREM" }, [RF.VALIDE_CDL]: true })).toMatchObject({ retenu: true });
    expect(versReleve("f", { ...formulaire, [RF.SUPPRIME_LE]: "2026-12-16" })).toBeNull();
  });
});
