import { describe, expect, it } from "vitest";
import { RELEVES_FIELDS as R } from "@/lib/airtable/constants";
import {
  avertissements,
  historiqueComplete,
  ligneHistorique,
  ligneSuppression,
  validerSuppression,
  validerCorrection,
  valeursFormulaire,
  versReleveCorrigeable,
  type ReleveCorrigeable,
} from "./correction-saisie";

const avant = versReleveCorrigeable("rec1", {
  [R.DATE]: "2026-12-01",
  [R.HEURE]: "09:00",
  [R.ETAT_REJET]: "Rejet ouvert",
  [R.PH_SORTIE]: 7.2,
  [R.INDEX_COMPTEUR]: 1500,
  [R.AUTEUR]: "Intervenant SOLREM",
  [R.ORGANISME]: "SOLREM",
  [R.OBSERVATIONS]: "RAS",
  [R.PASSAGES]: ["recP"],
}) as ReleveCorrigeable;

const ctx = {
  aujourdhui: "2026-12-08",
  autres: [
    { date: "2026-11-28", heure: "10:00", index: 1400 },
    { date: "2026-12-04", heure: "10:00", index: 1600 },
  ],
};
const brut = (changes: Record<string, string> = {}) => ({ ...valeursFormulaire(avant), motif: "Fiche papier relue", ...changes });

describe("versReleveCorrigeable", () => {
  it("lit les champs de traçabilité et le passage lié", () => {
    expect(avant.organisme).toBe("SOLREM");
    expect(avant.historique).toBe("");
    expect(avant.passageIds).toEqual(["recP"]);
  });
});

describe("valeursFormulaire", () => {
  it("pré-remplit les nombres à la française et les cases", () => {
    const v = valeursFormulaire(avant);
    expect(v.phSortie).toBe("7,2");
    expect(v.phEntree).toBe("");
    expect(v.valide).toBe("");
    expect(v.etat).toBe("Rejet ouvert");
  });
});

describe("validerCorrection", () => {
  it("ne retient que les champs modifiés, avec ancienne et nouvelle valeur", () => {
    const r = validerCorrection(brut({ phSortie: "7,4" }), avant, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.champs).toEqual({ [R.PH_SORTIE]: 7.4 });
    expect(r.valeur.changements).toEqual([{ cle: "phSortie", libelle: "pH sortie", avant: "7,2", apres: "7,4" }]);
  });

  it("efface une valeur vidée (null, jamais 0) et le trace « (vide) »", () => {
    const r = validerCorrection(brut({ phSortie: "" }), avant, ctx);
    expect(r.ok && r.valeur.champs[R.PH_SORTIE]).toBe(null);
    expect(r.ok && r.valeur.changements[0].apres).toBe("(vide)");
  });

  it("exige un motif", () => {
    const r = validerCorrection(brut({ phSortie: "7,4", motif: "" }), avant, ctx);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erreurs.map((e) => e.champ)).toContain("motif");
  });

  it("refuse une correction sans changement", () => {
    const r = validerCorrection(brut(), avant, ctx);
    expect(r.ok).toBe(false);
  });

  it("applique les bornes de la saisie terrain et refuse une date future", () => {
    const r = validerCorrection(brut({ phSortie: "17", date: "2026-12-09" }), avant, ctx);
    expect(!r.ok && r.erreurs.map((e) => e.champ).sort()).toEqual(["date", "phSortie"]);
  });

  it("admet une date ancienne (pas de fenêtre de retard pour une correction)", () => {
    const r = validerCorrection(brut({ date: "2026-11-30", index: "1450" }), avant, ctx);
    expect(r.ok).toBe(true);
  });

  it("garde l'index entre les relevés qui l'encadrent", () => {
    const bas = validerCorrection(brut({ index: "1300" }), avant, ctx);
    expect(!bas.ok && bas.erreurs[0].champ).toBe("index");
    const haut = validerCorrection(brut({ index: "1700" }), avant, ctx);
    expect(!haut.ok && haut.erreurs[0].message).toMatch(/postérieur/);
    expect(validerCorrection(brut({ index: "1550,5" }), avant, ctx).ok).toBe(true);
  });

  it("n'est pas bloquée par une incohérence d'index ancienne si l'index n'est pas touché", () => {
    const incoherent = { ...avant, index: 1300 };
    const brutIncoherent = { ...valeursFormulaire(incoherent), motif: "Fiche papier relue", phSortie: "7,4" };
    expect(validerCorrection(brutIncoherent, incoherent, ctx).ok).toBe(true);
  });

  it("trace la validation CDL et les textes", () => {
    const r = validerCorrection(brut({ valide: "on", observations: "Curage du décanteur" }), avant, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.champs[R.VALIDE_CDL]).toBe(true);
    expect(r.valeur.changements.map((c) => `${c.avant} → ${c.apres}`)).toEqual(["« RAS » → « Curage du décanteur »", "non → oui"]);
  });
});

describe("historique", () => {
  it("signe et date la correction, avec le motif", () => {
    const r = validerCorrection(brut({ phSortie: "7,4", heure: "09:30" }), avant, ctx);
    if (!r.ok) throw new Error("correction refusée");
    const ligne = ligneHistorique("2026-12-08", "Administratrice", r.valeur);
    expect(ligne).toBe("08/12/2026, correction par Administratrice — Heure : 09:00 → 09:30 ; pH sortie : 7,2 → 7,4. Motif : Fiche papier relue");
  });

  it("ajoute sans jamais réécrire", () => {
    expect(historiqueComplete("", "b")).toBe("b");
    expect(historiqueComplete("a\n", "b")).toBe("a\nb");
  });

  it("signale ce qui n'est pas recalculé", () => {
    const r = validerCorrection(brut({ date: "2026-11-30", etat: "Recirculation" }), avant, ctx);
    if (!r.ok) throw new Error("correction refusée");
    expect(avertissements(r.valeur, true)).toHaveLength(2);
    expect(avertissements(r.valeur, false)).toHaveLength(1);
  });
});

describe("suppression d'un relevé", () => {
  it("exige un motif et la confirmation", () => {
    expect(validerSuppression({ motif: "", confirmation: "on" }).ok).toBe(false);
    expect(validerSuppression({ motif: "Doublon de saisie", confirmation: "" }).ok).toBe(false);
    const v = validerSuppression({ motif: "  Doublon   de saisie ", confirmation: "on" });
    expect(v.ok && v.motif).toBe("Doublon de saisie");
  });
  it("trace la suppression sans e-mail", () => {
    const l = ligneSuppression("2026-12-09", "C. Lacome", "Saisie de test");
    expect(l).toBe("09/12/2026, suppression par C. Lacome. Motif : Saisie de test");
    expect(l).not.toContain("@");
  });
  it("un relevé supprimé est ignoré partout (versReleve renvoie null)", () => {
    expect(versReleveCorrigeable("rec2", { [R.DATE]: "2026-12-01", [R.SUPPRIME_LE]: "2026-12-09" })).toBeNull();
    expect(versReleveCorrigeable("rec3", { [R.DATE]: "2026-12-01" })).not.toBeNull();
  });
});

describe("correction des voyants d'alarme du décanteur", () => {
  it("un voyant non relevé se lit « Non relevé » et peut être corrigé en rouge, tracé dans l'historique", () => {
    expect(valeursFormulaire(avant).voyantBoues).toBe("Non relevé");
    const v = validerCorrection(brut({ voyantBoues: "Rouge" }), avant, ctx);
    expect(v.ok && v.valeur.champs).toEqual({ [R.VOYANT_BOUES]: "Rouge" });
    expect(v.ok && v.valeur.changements[0]).toMatchObject({ avant: "non relevé", apres: "rouge" });
  });
  it("refuse une valeur hors liste", () => {
    expect(validerCorrection(brut({ voyantHc: "Orange" }), avant, ctx).ok).toBe(false);
  });
});
