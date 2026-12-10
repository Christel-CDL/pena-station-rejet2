import { describe, expect, it } from "vitest";
import { accesContrat, can, estSolrem, isRole, permissionsDuRole, PERMISSIONS } from "./roles";

describe("matrice des rôles (PASSATION § 3)", () => {
  it("admin possède toutes les permissions sauf la décision sur les situations (pilotage PENA)", () => {
    expect([...permissionsDuRole("admin")].sort()).toEqual(PERMISSIONS.filter((p) => p !== "decider_situation").sort());
  });

  it("prestataire (SOLREM) : suivis, saisie, planning, dépôt, Contrat ; pas d'exports", () => {
    expect(can("prestataire", "consulter_suivis")).toBe(true);
    expect(can("prestataire", "saisir_passage")).toBe(true);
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
    // Comptes rendus de l'app de suivi (dossier ICPE) : administratrice seule (décision du 10/12/2026).
    expect(can("pilotage", "reprendre_suivi")).toBe(false);
    expect(can("prestataire", "reprendre_suivi")).toBe(false);
    expect(can("admin", "reprendre_suivi")).toBe(true);
  });

  it("contrat (décisions du 09/12/2026) : SOLREM et PENA consultent ; dépôt SOLREM, avis administratrice, décision pilotage", () => {
    const solrem = { role: "prestataire", organisation: "SOLREM" };
    const penaTerrain = { role: "prestataire", organisation: "PENA Métaux" };
    const pilotage = { role: "pilotage", organisation: "PENA Métaux" };
    const admin = { role: "admin", organisation: "CDL Expertises" };
    const lecture = { role: "lecture", organisation: "SOLREM" };
    expect(estSolrem(" solrem ")).toBe(true);
    expect([solrem, pilotage, admin].every((u) => accesContrat(u, "consulter_contrat"))).toBe(true);
    expect(accesContrat(penaTerrain, "consulter_contrat")).toBe(false);
    expect(accesContrat(lecture, "consulter_contrat")).toBe(false);
    expect(accesContrat(solrem, "deposer_situation")).toBe(true);
    expect(accesContrat(penaTerrain, "deposer_situation")).toBe(false);
    expect(accesContrat(pilotage, "deposer_situation")).toBe(false);
    expect(accesContrat(admin, "aviser_situation")).toBe(true);
    expect(accesContrat(pilotage, "aviser_situation")).toBe(false);
    expect(accesContrat(pilotage, "decider_situation")).toBe(true);
    expect(accesContrat(admin, "decider_situation")).toBe(false);
    expect(accesContrat(solrem, "decider_situation")).toBe(false);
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
