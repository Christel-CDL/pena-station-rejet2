import { describe, expect, it } from "vitest";
import { bornesDuMois, construireBilan, libelleMois, moisDepuis, moisPrecedent } from "./bilan-mensuel";
import type { DonneesMesures } from "./airtable/mesures";
import type { Prelevement } from "./airtable/mesures-regles";
import type { Commentaire } from "./commentaires";

const prel = (id: string, date: string, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point: "Sortie résine (eaux traitées)", type: "Ponctuel", cadre: "", laboratoire: "Eurofins",
  numeroRapport: `R-${id}`, debitM3h: 20, volume24h: null, observations: "", valide: true, devenir: "Rejeté au milieu", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});
const seuil = (parametreId: string, concMax: number, fluxMax: number | null, referentiel: "VLE en vigueur" | "VLE au 01/01/2027" = "VLE en vigueur") => ({
  parametreId, referentiel, seuil: { concMax, concMin: null, fluxMax, unite: "mg/L", source: "AP", statut: "" },
});
const commentaire = (id: string, date: string, statut: Commentaire["statut"]): Commentaire => ({
  id, titre: id, ecran: "Résultats", texte: "t", redigePar: "CDL", date, statut, diffusion: "Sans SOLREM", valideLe: "",
});

const d: DonneesMesures = {
  prelevements: [
    prel("a", "2026-11-19"), // zinc 0,2 mg/L : dépasse 0,1 ; flux 0,2 × 480 = 96 g/j > 50
    prel("b", "2026-11-25", { devenir: "Recirculé vers le bassin" }),
    prel("dec", "2026-11-03", { point: "Sortie décanteur (avant unité de finition)", laboratoire: "LPL" }),
    prel("nv", "2026-11-26", { valide: false }),
    prel("brut", "2026-11-19", { point: "Bassin (eaux brutes)" }),
    prel("oct", "2026-10-30"),
    prel("r3", "2026-11-19", { rejet: "Rejet 3" }),
  ],
  resultats: [res("a", "zn", 0.2), res("a", "cd", null, 0.0005), res("b", "zn", 0.5), res("dec", "zn", 0.05), res("nv", "zn", 9), res("oct", "zn", 9)],
  parametres: [
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "cd", nom: "Cadmium", symbole: "Cd", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "hg", nom: "Mercure", symbole: "Hg", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "cond", nom: "Conductivité", symbole: "", unite: "µS/cm", famille: "Physico-chimie", suiviArrete: false },
  ],
  seuils: [seuil("zn", 0.1, 50), seuil("cd", 0.001, 1), seuil("hg", 0.0005, 0.5), seuil("zn", 0.05, 25, "VLE au 01/01/2027")],
  journal: [
    { id: "j1", date: "2026-11-20", titre: "Panne pompe", type: "Panne", description: "", incidence: "", statut: "", source: "", commentaire: "" },
    { id: "j0", date: "2026-10-31", titre: "Hors mois", type: "Panne", description: "", incidence: "", statut: "", source: "", commentaire: "" },
  ],
};

describe("bilan mensuel : dates", () => {
  it("valide le mois demandé et propose le mois précédent par défaut", () => {
    expect(moisDepuis("2026-11")).toBe("2026-11");
    expect(moisDepuis("2026-13")).toBeNull();
    expect(moisDepuis("../x")).toBeNull();
    expect(moisPrecedent("2026-12-09")).toBe("2026-11");
    expect(moisPrecedent("2027-01-05")).toBe("2026-12");
  });
  it("borne le mois, années bissextiles comprises", () => {
    expect(bornesDuMois("2026-11")).toEqual({ debut: "2026-11-01", fin: "2026-11-30" });
    expect(bornesDuMois("2028-02").fin).toBe("2028-02-29");
    expect(libelleMois("2026-11")).toBe("novembre 2026");
  });
});

describe("bilan mensuel : contenu", () => {
  const b = construireBilan(d, [commentaire("c1", "2026-11-21", "Validé"), commentaire("c2", "2026-11-22", "À valider"), commentaire("c3", "2026-10-01", "Validé")], "2026-11");

  it("retient les prélèvements validés du mois au rejet 2, sortie de l'unité et sortie du décanteur", () => {
    expect(b.prelevements.map((p) => p.prelevement.id)).toEqual(["dec", "a", "b"]);
    expect(b.prelevements[0].avantFinition).toBe(true);
    expect(b.nonValides).toBe(1);
    expect(b.referentiel).toBe("VLE en vigueur");
  });

  it("juge concentration et flux séparément ; eaux recirculées sans conformité ni flux", () => {
    const a = b.prelevements.find((p) => p.prelevement.id === "a")!;
    expect(a.depassementsConcentration).toEqual(["Zinc"]);
    expect(a.depassementsFlux).toEqual(["Zinc"]);
    // Cadmium < LQ (0,0005 ≤ 0,001) : conforme, jamais compté comme 0 ni comme dépassement.
    expect(a.lignes.find((l) => l.parametre.id === "cd")?.etatConcentration).toBe("conforme");
    const r = b.prelevements.find((p) => p.prelevement.id === "b")!;
    expect(r.recircule).toBe(true);
    expect(r.depassementsConcentration).toEqual([]);
    expect(b.synthese).toEqual({ prelevements: 3, rejetes: 2, recircules: 1, depassementsConcentration: 1, depassementsFlux: 1 });
  });

  it("liste les paramètres de l'arrêté non analysés, le journal et les seuls commentaires validés du mois", () => {
    expect(b.parametresNonAnalyses).toEqual(["Mercure"]);
    expect(b.journal.map((e) => e.id)).toEqual(["j1"]);
    expect(b.commentaires.map((c) => c.id)).toEqual(["c1"]);
  });

  it("applique les VLE 2027 à partir de janvier 2027", () => {
    expect(construireBilan(d, [], "2027-01").referentiel).toBe("VLE au 01/01/2027");
  });
});
