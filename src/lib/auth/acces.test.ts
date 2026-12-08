import { describe, expect, it } from "vitest";
import { accesActif } from "./acces";
import { secretValide } from "./secret-regles";

describe("fin d'accès", () => {
  const mi = new Date(2027, 0, 15, 12, 0, 0);

  it("sans date de fin : accès ouvert", () => {
    expect(accesActif(null, mi)).toBe(true);
  });

  it("date de fin incluse : actif le jour même, inactif le lendemain", () => {
    expect(accesActif("2027-01-15", mi)).toBe(true);
    expect(accesActif("2027-01-14", mi)).toBe(false);
  });

  it("date invalide : refus", () => {
    expect(accesActif("pas-une-date", mi)).toBe(false);
  });
});

describe("secret de signature", () => {
  it("exige 32 caractères minimum", () => {
    expect(secretValide(undefined)).toBe(false);
    expect(secretValide("x".repeat(31))).toBe(false);
    expect(secretValide("x".repeat(32))).toBe(true);
  });
});
