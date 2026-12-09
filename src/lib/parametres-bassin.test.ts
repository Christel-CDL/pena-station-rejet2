import { describe, expect, it } from "vitest";
import { PARAMETRES_BASSIN_FIELDS as F } from "@/lib/airtable/constants";
import { historiqueBassinComplete, ligneHistoriqueBassin, validerParametre, valeursBassin, versParametre, type ParametreBassin } from "./parametres-bassin";

const vide = versParametre("p1", { [F.CLE]: "surfaceHa", [F.LIBELLE]: "Surface" }) as ParametreBassin;

describe("lecture", () => {
  it("clé inconnue écartée, valeur absente = à renseigner (null)", () => {
    expect(versParametre("x", { [F.CLE]: "autre" })).toBeNull();
    expect(vide).toMatchObject({ cle: "surfaceHa", valeur: null, source: "" });
  });
  it("valeurs pour les calculs : rien de supposé", () => {
    expect(valeursBassin([])).toEqual({ surfaceHa: null, coefRuissellement: null, capaciteM3: null, hauteurMaxCm: null, seuilBouesCm: null, seuilHcSeparateurCm: null });
    expect(valeursBassin([{ ...vide, valeur: 2.5 }]).surfaceHa).toBe(2.5);
  });
});

describe("modification", () => {
  it("nombre à la française, source exigée", () => {
    expect(validerParametre({ valeur: "2,5", source: "Plan de récolement" }, vide)).toEqual({ ok: true, valeur: { valeur: 2.5, source: "Plan de récolement" } });
    expect(validerParametre({ valeur: "2,5", source: "" }, vide).ok).toBe(false);
  });
  it("bornes : coefficient entre 0 et 1", () => {
    const coef = { ...vide, cle: "coefRuissellement" as const };
    expect(validerParametre({ valeur: "1,5", source: "Étude" }, coef).ok).toBe(false);
    expect(validerParametre({ valeur: "abc", source: "Étude" }, coef).ok).toBe(false);
    expect(validerParametre({ valeur: "0,8", source: "Étude" }, coef).ok).toBe(true);
  });
  it("vider remet « à renseigner » ; refus si rien ne change", () => {
    const rempli = { ...vide, valeur: 2.5, source: "Plan" };
    expect(validerParametre({ valeur: "", source: "Valeur erronée" }, rempli)).toEqual({ ok: true, valeur: { valeur: null, source: "Valeur erronée" } });
    expect(validerParametre({ valeur: "2,5", source: "Plan" }, rempli).ok).toBe(false);
  });
  it("historique signé, daté, sourcé, jamais réécrit", () => {
    const l = ligneHistoriqueBassin("2026-12-09", "C. Lacome", vide, { valeur: 2.5, source: "Plan" });
    expect(l).toBe("09/12/2026, C. Lacome : (vide) → 2,5 ha. Source : Plan");
    expect(historiqueBassinComplete("a", l)).toBe(`a\n${l}`);
  });
});
