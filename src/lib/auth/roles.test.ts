import { describe, expect, it } from "vitest";
import { can, isRole, permissionsDuRole, PERMISSIONS } from "./roles";

describe("matrice des rôles (PASSATION § 3)", () => {
  it("admin possède toutes les permissions", () => {
    expect([...permissionsDuRole("admin")].sort()).toEqual([...PERMISSIONS].sort());
  });

  it("prestataire (SOLREM) : suivis, saisie, planning, dépôt ; ni Contrat ni exports", () => {
    expect(can("prestataire", "consulter_suivis")).toBe(true);
    expect(can("prestataire", "saisir_passage")).toBe(true);
    expect(can("prestataire", "consulter_contrat")).toBe(false);
    expect(can("prestataire", "exporter")).toBe(false);
    expect(can("prestataire", "gerer_comptes")).toBe(false);
  });

  it("pilotage (PENA) : Contrat, exports, rapports, saisie pour son personnel et journal ; pas de correction ni de comptes", () => {
    expect(can("pilotage", "consulter_contrat")).toBe(true);
    expect(can("pilotage", "exporter")).toBe(true);
    expect(can("pilotage", "exporter_bilan")).toBe(false);
    expect(can("prestataire", "exporter_bilan")).toBe(false);
    expect(can("admin", "exporter_bilan")).toBe(true);
    expect(can("pilotage", "deposer_rapport")).toBe(true);
    expect(can("pilotage", "planifier_passage")).toBe(true);
    expect(can("pilotage", "saisir_passage")).toBe(true);
    expect(can("pilotage", "ajouter_evenement")).toBe(true);
    expect(can("pilotage", "parametrer_bassin")).toBe(true);
    expect(can("prestataire", "parametrer_bassin")).toBe(false);
    expect(can("lecture", "parametrer_bassin")).toBe(false);
    expect(can("prestataire", "ajouter_evenement")).toBe(false);
    expect(can("pilotage", "valider_prelevement")).toBe(false);
    expect(can("pilotage", "corriger_saisie")).toBe(false);
    expect(can("pilotage", "gerer_comptes")).toBe(false);
  });

  it("lecture seule : suivis uniquement", () => {
    expect(permissionsDuRole("lecture")).toEqual(["consulter_suivis"]);
  });

  it("rôle inconnu : aucune permission", () => {
    expect(permissionsDuRole("inconnu")).toEqual([]);
    expect(can("", "consulter_suivis")).toBe(false);
    expect(isRole("inconnu")).toBe(false);
    expect(isRole("admin")).toBe(true);
  });
});
