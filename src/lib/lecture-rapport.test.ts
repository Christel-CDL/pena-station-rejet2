import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lireRapport, preremplir, symboleDuLibelle, uniteNormalisee } from "./lecture-rapport";
import { lignesDesFragments } from "./lecture-lignes";

// Lignes extraites des rapports réels (noms de personnes retirés) : Eurofins 26E218321 (02/12/2026, avec réserves),
// Eurofins 26E218777 (03/12/2026, accrédité), LPL 1257669 (10/04/2026, bilan 24 h du rejet 2 avant l'unité).
const fixture = (nom: string) => readFileSync(join(__dirname, "__fixtures__", "lecture", `${nom}.txt`), "utf8").split("\n");

const valeurs = (l: ReturnType<typeof lireRapport>, i: number) =>
  Object.fromEntries(l!.echantillons[i].valeurs.map((v) => [v.symbole, `${v.reserves.join(" ")}${v.reserves.length ? " " : ""}${v.texte} ${v.unite}`]));

describe("lecture d'un rapport Eurofins", () => {
  const l = lireRapport(fixture("eurofins-reserves"));

  it("reconnaît le laboratoire, le dossier et le cadre SOLREM", () => {
    expect(l?.laboratoire).toBe("Eurofins Saverne");
    expect(l?.numeroRapport).toBe("26E218321");
    expect(l?.cadre).toBe("Suivi des performances SOLREM");
  });

  it("sépare eaux traitées (001) et eaux brutes (002), avec date, heure et débit", () => {
    expect(l?.echantillons.map((e) => [e.numero, e.point, e.date, e.heure, e.debitM3h])).toEqual([
      ["001", "Sortie résine (eaux traitées)", "2026-12-02", "14:00", 25],
      ["002", "Bassin (eaux brutes)", "2026-12-02", "14:00", 25],
    ]);
  });

  it("lit les valeurs, les < LQ et les réserves ▲ #, sans reprendre l'annexe des LQ", () => {
    expect(valeurs(l, 0)).toEqual({
      pH: "▲ # 7,1 unité pH",
      "Cond.": "▲ # 345 µS/cm",
      MES: "▲ # 2,2 mg/L",
      Cd: "<0,40 µg/L",
      Cu: "31,6 µg/L",
      Ni: "<4,00 µg/L",
      Pb: "11,8 µg/L",
      Zn: "32 µg/L",
    });
    expect(valeurs(l, 1).Zn).toBe("396 µg/L");
    expect(l?.echantillons[0].observations.join(" ")).toContain("▲ accréditation retirée : pH, Cond., MES.");
  });

  it("signale la date de commande erronée et retient la date de prélèvement", () => {
    expect(l?.avertissements.join(" ")).toContain("La commande indique le 02/11/2026");
  });

  it("rapport accrédité (*) : aucune réserve", () => {
    const a = lireRapport(fixture("eurofins-accredite"));
    expect(a?.numeroRapport).toBe("26E218777");
    expect(a?.echantillons.map((e) => [e.date, e.heure, e.debitM3h])).toEqual([["2026-12-03", "10:40", 30], ["2026-12-03", "10:40", 30]]);
    expect(valeurs(a, 0).pH).toBe("7,3 unité pH");
    expect(valeurs(a, 1).Cd).toBe("1,80 µg/L");
    expect(a?.echantillons.flatMap((e) => e.valeurs).every((v) => v.reserves.length === 0)).toBe(true);
  });
});

describe("lecture d'un rapport LPL", () => {
  const l = lireRapport(fixture("lpl-24h"));

  it("bilan 24 h du rejet 2 : dossier, date, volume, point et cadre", () => {
    expect(l?.laboratoire).toBe("LPL");
    expect(l?.numeroRapport).toBe("1257669");
    expect(l?.cadre).toBe("Autosurveillance arrêté préfectoral");
    const e = l!.echantillons[0];
    expect([e.date, e.heure, e.type, e.volume24h, e.point]).toEqual(["2026-04-10", "09:15", "Moyen 24 h", 54.36, "Sortie décanteur (avant unité de finition)"]);
  });

  it("ne lit que les feuillets de résultats (pas le tableau de synthèse des normes)", () => {
    const v = valeurs(l, 0);
    expect(v.Cu).toBe("38,6 µg/L"); // la synthèse en tête affiche « Cuivre | 250 | 11 | 38,6 … »
    expect(v.DCO).toBe("83,7 mg/L");
    expect(v["Cr VI"]).toBe("<10 µg/L");
    expect(v.Cr).toBe("<2 µg/L");
    expect(v.HCT).toBe("0,24 mg/L");
    expect(v.pH).toBe("7,8 unité pH");
  });

  it("liste les paramètres du rapport absents de l'app", () => {
    expect(l?.nonRepris).toContain("Nitrate (exprimé en N)");
    expect(l?.nonRepris).not.toContain("Cuivre");
  });
});

describe("correspondances et unités", () => {
  it("reconnaît les libellés des laboratoires", () => {
    expect(symboleDuLibelle("Cadmium (Cd)")).toBe("Cd");
    expect(symboleDuLibelle("Chrome VI")).toBe("Cr VI");
    expect(symboleDuLibelle("Chrome")).toBe("Cr");
    expect(symboleDuLibelle("(Log33) pH in situ")).toBe("pH");
    expect(symboleDuLibelle("Matière en suspension »")).toBe("MES");
    expect(symboleDuLibelle("Fer + Aluminium")).toBeNull();
    expect(symboleDuLibelle("Température")).toBeNull();
  });

  it("normalise les unités (μ grec, mg O2/l)", () => {
    expect(uniteNormalisee("μg/l")).toBe("µg/L");
    expect(uniteNormalisee("mg O2/l")).toBe("mg/L");
    expect(uniteNormalisee("Unité pH")).toBe("unité pH");
    expect(uniteNormalisee("NF EN 872")).toBeNull();
  });

  it("rapport non reconnu : rien n'est proposé", () => {
    expect(lireRapport(["Facture", "Total | 120,00 €"])).toBeNull();
  });

  it("reconstitue les lignes à partir des fragments positionnés", () => {
    expect(lignesDesFragments([
      { x: 200, y: 500, texte: "31.6" },
      { x: 20, y: 500.8, texte: "Cuivre (Cu)" },
      { x: 20, y: 480, texte: "Zinc (Zn)" },
    ])).toEqual(["Cuivre (Cu) | 31.6", "Zinc (Zn)"]);
  });
});

describe("préremplissage du formulaire de dépôt", () => {
  const parametres = [
    { id: "recPH", symbole: "pH", unite: "unité pH" },
    { id: "recCU", symbole: "Cu", unite: "mg/L" },
    { id: "recCD", symbole: "Cd", unite: "mg/L" },
    { id: "recCOND", symbole: "Cond.", unite: "µS/cm" },
  ];
  const [traitees, brutes] = preremplir(lireRapport(fixture("eurofins-reserves"))!, parametres);

  it("remplit l'en-tête, les valeurs (réserves comprises) et l'unité du rapport", () => {
    expect(traitees.champs).toMatchObject({
      laboratoire: "Eurofins Saverne",
      numeroRapport: "26E218321",
      date: "2026-12-02",
      point: "Sortie résine (eaux traitées)",
      type: "Ponctuel",
      cadre: "Suivi des performances SOLREM",
      debitM3h: "25",
      v_recPH: "▲ # 7,1",
      u_recPH: "unité pH",
      v_recCU: "31,6",
      u_recCU: "µg/L",
      v_recCD: "<0,40",
      v_recCOND: "▲ # 345",
    });
    expect(traitees.repris).toBe(4);
    expect(traitees.champs.observations).toContain("Lecture automatique du rapport Eurofins Saverne n° 26E218321, échantillon 001, prélevé à 14:00.");
  });

  it("libellé de choix sans la référence du laboratoire", () => {
    expect(traitees.libelle).toBe("001 · Sortie résine (eaux traitées) · 02/12/2026 14:00");
    expect(brutes.libelle).toBe("002 · Bassin (eaux brutes) · 02/12/2026 14:00");
  });

  it("signale les paramètres lus mais absents de la base", () => {
    expect(brutes.ignores).toEqual(expect.arrayContaining(["Zinc (Zn) (396 µg/L)"]));
  });
});
