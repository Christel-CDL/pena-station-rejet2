import { describe, expect, it } from "vitest";
import { versUtilisateur } from "./utilisateurs-regles";
import { UTILISATEURS_FIELDS as F } from "./constants";

const base = {
  [F.EMAIL]: "  Christel.Lacome@Example.fr ",
  [F.NOM]: "Christel Lacome",
  [F.ORGANISATION]: "CDL Expertises",
  [F.ROLE]: "admin",
  [F.STATUT]: "Actif",
};

describe("conversion d'un enregistrement UTILISATEURS", () => {
  it("normalise l'e-mail et lit le rôle et le statut", () => {
    const u = versUtilisateur("rec1", base);
    expect(u).toEqual({
      id: "rec1",
      nom: "Christel Lacome",
      email: "christel.lacome@example.fr",
      organisation: "CDL Expertises",
      role: "admin",
      actif: true,
      finAcces: null,
    });
  });

  it("statut Suspendu : compte inactif", () => {
    expect(versUtilisateur("rec1", { ...base, [F.STATUT]: "Suspendu" })?.actif).toBe(false);
  });

  it("rôle inconnu ou absent : refus (null)", () => {
    expect(versUtilisateur("rec1", { ...base, [F.ROLE]: "Contributeur" })).toBeNull();
    expect(versUtilisateur("rec1", { ...base, [F.ROLE]: undefined })).toBeNull();
  });

  it("e-mail absent : refus (null)", () => {
    expect(versUtilisateur("rec1", { ...base, [F.EMAIL]: "" })).toBeNull();
  });

  it("date de fin d'accès conservée", () => {
    expect(versUtilisateur("rec1", { ...base, [F.FIN_ACCES]: "2027-01-31" })?.finAcces).toBe("2027-01-31");
  });
});
