import { describe, expect, it } from "vitest";
import { apparier, construireEfficacite, estMiseEnRoute, texteAbattement } from "./efficacite";
import type { DonneesMesures } from "./airtable/mesures";
import type { Prelevement } from "./airtable/mesures-regles";

const S = "Sortie résine (eaux traitées)";
const E = "Bassin (eaux brutes)";
const prel = (id: string, date: string, point: string, rapport: string, debit: number | null, extra: Partial<Prelevement> = {}): Prelevement => ({
  id, nom: id, date, rejet: "Rejet 2", point, type: "Ponctuel", cadre: "", laboratoire: "Eurofins Saverne",
  numeroRapport: rapport, debitM3h: debit, volume24h: null, observations: "", valide: true, devenir: "", ...extra,
});
const res = (prelevementId: string, parametreId: string, valeur: number | null, lq: number | null = null) => ({
  id: `${prelevementId}-${parametreId}`, prelevementId, parametreId,
  mesure: { valeur, inferieurLQ: valeur === null, lq, unite: "mg/L", valeurRapportee: "" },
});

const d: DonneesMesures = {
  prelevements: [
    prel("s17", "2026-11-17", S, "R17", 10), prel("e17", "2026-11-17", E, "R17", null),
    prel("s19a", "2026-11-19", S, "R19a", 15), prel("s19b", "2026-11-19", S, "R19b", 15),
    prel("e19a", "2026-11-19", E, "R19a", null), prel("e19b", "2026-11-19", E, "R19b", null),
    prel("s24", "2026-11-24", S, "R24", 20), prel("e24", "2026-11-24", E, "R24", null),
    prel("s25", "2026-11-25", S, "R25", 25), prel("e25", "2026-11-25", E, "R25", null, { valide: false }),
  ],
  resultats: [
    res("s17", "cu", 0.03), res("e17", "cu", 0.1), res("s17", "ph", 7), res("e17", "ph", 7.5),
    res("s19a", "cu", 0.02), res("e19a", "cu", 0.04), res("s19b", "cu", 0.05), res("e19b", "cu", 0.04),
    res("s24", "cu", 0.02), res("e24", "cu", 0.06), res("s24", "zn", null, 0.005), res("e24", "zn", 0.1),
    res("s25", "cu", 0.01), res("e25", "cu", 0.08),
  ],
  parametres: [
    { id: "cu", nom: "Cuivre", symbole: "Cu", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "zn", nom: "Zinc", symbole: "Zn", unite: "mg/L", famille: "Métaux", suiviArrete: true },
    { id: "ph", nom: "pH", symbole: "pH", unite: "unité pH", famille: "Physico-chimie", suiviArrete: true },
  ],
  seuils: [{ parametreId: "cu", referentiel: "VLE au 01/01/2027", seuil: { concMax: 0.011, concMin: null, fluxMax: null, unite: "mg/L", source: "AP", statut: "" } }],
  journal: [{ id: "j", date: "2026-11-24", titre: "Changement de palier", type: "", description: "", incidence: "", statut: "", source: "CR SOLREM", commentaire: "" }],
};

describe("efficacité", () => {
  const e = construireEfficacite(d, false);

  it("appariement par rapport, puis par jour si une seule eau brute", () => {
    expect(apparier(d.prelevements[2], d.prelevements.filter((p) => p.point === E))?.id).toBe("e19a");
    const sansRapport = { ...d.prelevements[0], numeroRapport: "" };
    expect(apparier(sansRapport, [d.prelevements[1]])?.id).toBe("e17");
    expect(apparier(sansRapport, [d.prelevements[4], d.prelevements[5]])).toBeNull();
  });

  it("eau brute non validée : pas d'abattement, sortie signalée", () => {
    expect(e.paires.map((p) => p.libelle)).toEqual(["17/11", "19/11 n°1", "19/11 n°2", "24/11"]);
    expect(e.sansEntree).toEqual(["25/11"]);
  });

  it("abattements, minorant si sortie < LQ, pH exclu", () => {
    const p24 = e.paires.find((p) => p.libelle === "24/11")!;
    expect(texteAbattement(p24.mesures.get("cu")?.abattement)).toBe("67 %");
    expect(texteAbattement(p24.mesures.get("zn")?.abattement)).toBe("> 95 %");
    expect(e.paires[0].mesures.has("ph")).toBe(false);
    expect(e.parametres.map((p) => p.id)).toEqual(["cu", "zn"]); // ordre d'affichage (rang)
  });

  it("abattement négatif conservé", () => {
    expect(texteAbattement(e.paires[2].mesures.get("cu")?.abattement)).toBe("-25 %");
  });

  it("mise en route jusqu'au 23/11 inclus", () => {
    expect(estMiseEnRoute("2026-11-23")).toBe(true);
    expect(estMiseEnRoute("2026-11-24")).toBe(false);
    expect(e.paires.map((p) => p.miseEnRoute)).toEqual([true, true, true, false]);
  });

  it("paliers de débit et contexte daté", () => {
    expect(e.paliers.map((p) => p.debitM3h)).toEqual([10, 15, 20]);
    expect(e.paliers[0].contexte).toEqual(["Mise en route (résine neuve)", "Un seul prélèvement"]);
    expect(e.paliers[2].contexte).toEqual(["Un seul prélèvement", "24/11 : Changement de palier (CR SOLREM)"]);
    expect(e.seuils.get("cu")).toEqual([{ referentiel: "VLE au 01/01/2027", concMax: 0.011 }]);
  });

  it("texte", () => {
    expect(texteAbattement(null)).toBe("—");
    expect(texteAbattement({ pourcent: 100.4, minorant: false })).toBe("100 %");
  });
});

describe("efficacité : référence avant finition (décanteur seul)", () => {
  const DEC = "Sortie décanteur (avant unité de finition)";
  const avecRef: DonneesMesures = {
    ...d,
    prelevements: [
      ...d.prelevements,
      prel("d13", "2026-01-13", DEC, "1235989", null, { laboratoire: "LPL" }),
      prel("b13", "2026-01-13", E, "1235988", null, { laboratoire: "LPL" }),
      prel("d02", "2026-02-04", DEC, "", null, { laboratoire: "LPL" }),
      prel("d2025", "2025-06-11", DEC, "", null),
    ],
    resultats: [...d.resultats, res("d13", "cu", 0.105), res("b13", "cu", 0.35), res("d02", "cu", 0.255)],
  };
  const r = construireEfficacite(avecRef, false);
  const e0 = construireEfficacite(d, false);
  it("apparie la sortie du décanteur à l'unique eau brute du jour, à part des paires de l'unité", () => {
    expect(r.reference.map((x) => [x.libelle, x.entree.id])).toEqual([["13/01", "b13"]]);
    expect(Math.round(r.reference[0].mesures.get("cu")!.abattement!.pourcent)).toBe(70);
    expect(r.referenceSansEntree).toEqual(["04/02"]);
    expect(r.paires.map((x) => x.sortie.id)).toEqual(e0.paires.map((x) => x.sortie.id));
    expect(r.paliers.flatMap((p) => p.paires).some((x) => x.sortie.point === DEC)).toBe(false);
  });
});
