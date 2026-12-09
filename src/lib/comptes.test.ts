import { describe, expect, it } from "vitest";
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { historiqueComplete, ligneCreation, ligneModification, trierComptes, validerModification, validerNouveauCompte, validite } from "./comptes";

const aujourdhui = "2026-12-09";
const u = (extra: Partial<Utilisateur> = {}): Utilisateur => ({ id: "u2", nom: "Victor L.", email: "v@solrem.example", organisation: "SOLREM", role: "prestataire", actif: true, finAcces: null, ...extra });
const nouveau = { nom: "Remplaçant SOLREM", email: " Remplacant@Solrem.example ", organisation: "SOLREM", role: "prestataire", finAcces: "2026-12-31", inviter: "on" };

describe("validité", () => {
  it("permanent, jusqu'au, expiré (date de fin incluse)", () => {
    const midi = new Date("2026-12-09T12:00:00");
    expect(validite(null, midi)).toEqual({ libelle: "Permanent", expire: false });
    expect(validite("2026-12-09", midi)).toEqual({ libelle: "Jusqu'au 09/12/2026", expire: false });
    expect(validite("2026-12-08", midi).expire).toBe(true);
  });
  it("tri : actifs d'abord, puis rôle, puis nom", () => {
    const l = trierComptes([u({ id: "a", nom: "Zoé", actif: false }), u({ id: "b", nom: "Bob", role: "lecture" }), u({ id: "c", nom: "Ana", role: "pilotage" })]);
    expect(l.map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
});

describe("création", () => {
  it("adresse normalisée, invitation demandée", () => {
    const v = validerNouveauCompte(nouveau, { aujourdhui, existants: [] });
    expect(v).toEqual({ ok: true, valeur: { nom: "Remplaçant SOLREM", email: "remplacant@solrem.example", organisation: "SOLREM", role: "prestataire", finAcces: "2026-12-31", inviter: true } });
  });
  it("adresse en double (casse ignorée), invalide ; rôle admin refusé ; fin d'accès passée refusée", () => {
    const dbl = validerNouveauCompte(nouveau, { aujourdhui, existants: [{ email: "remplacant@solrem.example" }] });
    expect(!dbl.ok && dbl.erreurs.map((e) => e.champ)).toEqual(["email"]);
    const r = validerNouveauCompte({ ...nouveau, email: "pas-une-adresse", role: "admin", finAcces: "2026-12-01" }, { aujourdhui, existants: [] });
    expect(!r.ok && r.erreurs.map((e) => e.champ).sort()).toEqual(["email", "finAcces", "role"]);
  });
});

describe("modification", () => {
  const base = { nom: "Victor L.", organisation: "SOLREM", role: "prestataire", statut: "Actif", finAcces: "" };
  it("suspension tracée", () => {
    const v = validerModification({ ...base, statut: "Suspendu" }, u(), { aujourdhui, moiId: "u1" });
    expect(v.ok && v.changements).toEqual([{ libelle: "Statut", avant: "Actif", apres: "Suspendu" }]);
    expect(v.ok && ligneModification(aujourdhui, "C. Lacome", v.changements)).toBe("09/12/2026, modifié par C. Lacome : Statut Actif → Suspendu.");
  });
  it("refus : compte administrateur, son propre compte, rien de changé", () => {
    expect(validerModification(base, u({ role: "admin" }), { aujourdhui, moiId: "u1" }).ok).toBe(false);
    expect(validerModification(base, u(), { aujourdhui, moiId: "u2" }).ok).toBe(false);
    expect(validerModification(base, u(), { aujourdhui, moiId: "u1" }).ok).toBe(false);
  });
  it("fin d'accès passée inchangée admise (compte expiré modifié pour autre chose)", () => {
    const expire = u({ finAcces: "2026-11-30" });
    const v = validerModification({ ...base, finAcces: "2026-11-30", role: "lecture" }, expire, { aujourdhui, moiId: "u1" });
    expect(v.ok && v.changements.map((c) => c.libelle)).toEqual(["Rôle"]);
  });
});

describe("historique", () => {
  it("création sans adresse e-mail, ajouts sans réécriture", () => {
    const v = validerNouveauCompte(nouveau, { aujourdhui, existants: [] });
    if (!v.ok) throw new Error("refus");
    const l = ligneCreation(aujourdhui, "C. Lacome", v.valeur);
    expect(l).toBe("09/12/2026, compte créé par C. Lacome : rôle prestataire, fin d'accès 31/12/2026, invitation demandée.");
    expect(l).not.toContain("@");
    expect(historiqueComplete("a", "b")).toBe("a\nb");
  });
});
