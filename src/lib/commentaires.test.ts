import { describe, expect, it } from "vitest";
import { commentairesDe, estVisible, transitionPermise, validerCommentaire, versCommentaire, type Commentaire } from "./commentaires";
import { COMMENTAIRES_FIELDS as F } from "./airtable/constants";

const c = (id: string, extra: Partial<Commentaire> = {}): Commentaire => ({
  id, titre: "", ecran: "Flux", texte: "Texte", redigePar: "C. Lacome", date: "2026-12-08", statut: "Validé", diffusion: "Sans SOLREM", valideLe: "", ...extra,
});
const admin = { role: "admin", organisation: "CDL Expertises" };
const solrem = { role: "prestataire", organisation: "SOLREM" };
const pena = { role: "pilotage", organisation: "PENA Métaux" };

describe("lecture Airtable", () => {
  it("convertit un enregistrement complet ; diffusion absente = restrictive", () => {
    const r = versCommentaire("r1", { [F.ECRAN]: "Flux", [F.TEXTE]: " Cuivre ", [F.DATE]: "2026-12-08", [F.STATUT]: { name: "À valider" }, [F.REDIGE_PAR]: "Claude (assistant IA) pour C. Lacome" });
    expect(r).toMatchObject({ ecran: "Flux", texte: "Cuivre", statut: "À valider", diffusion: "Sans SOLREM", redigePar: "Claude (assistant IA) pour C. Lacome" });
  });
  it("écarte un enregistrement incomplet ou hors listes", () => {
    expect(versCommentaire("r", { [F.ECRAN]: "Flux", [F.TEXTE]: "x", [F.DATE]: "2026-12-08" })).toBeNull();
    expect(versCommentaire("r", { [F.ECRAN]: "Autre", [F.TEXTE]: "x", [F.DATE]: "2026-12-08", [F.STATUT]: "Validé" })).toBeNull();
    expect(versCommentaire("r", { [F.ECRAN]: "Flux", [F.TEXTE]: " ", [F.DATE]: "2026-12-08", [F.STATUT]: "Validé" })).toBeNull();
  });
});

describe("visibilité", () => {
  it("l'administratrice voit à valider et validés, jamais retirés", () => {
    expect(estVisible(c("a", { statut: "À valider" }), admin)).toBe(true);
    expect(estVisible(c("a", { statut: "Retiré" }), admin)).toBe(false);
  });
  it("les autres : validés seulement ; « Sans SOLREM » caché à SOLREM", () => {
    expect(estVisible(c("a", { statut: "À valider" }), pena)).toBe(false);
    expect(estVisible(c("a"), pena)).toBe(true);
    expect(estVisible(c("a"), solrem)).toBe(false);
    expect(estVisible(c("a", { diffusion: "Tous les comptes" }), solrem)).toBe(true);
  });
  it("par écran, du plus récent au plus ancien", () => {
    const cs = [c("a", { date: "2026-12-01" }), c("b", { date: "2026-12-08" }), c("x", { ecran: "Efficacité" })];
    expect(commentairesDe(cs, "Flux", admin).map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("formulaire", () => {
  const ctx = { aujourdhui: "2026-12-08", nomAuteur: "C. Lacome" };
  it("signature posée côté serveur, mention de l'assistant", () => {
    const v = validerCommentaire({ ecran: "Flux", texte: " Le cuivre… ", redaction: "assistant", diffusion: "Sans SOLREM" }, ctx);
    expect(v).toEqual({ ok: true, valeur: { titre: "", ecran: "Flux", texte: "Le cuivre…", redigePar: "Claude (assistant IA) pour C. Lacome", date: "2026-12-08", diffusion: "Sans SOLREM" } });
    const moi = validerCommentaire({ ecran: "Flux", texte: "x", redaction: "moi", diffusion: "Tous les comptes" }, ctx);
    expect(moi.ok && moi.valeur.redigePar).toBe("C. Lacome");
  });
  it("refuse écran inconnu, texte vide, diffusion inconnue", () => {
    expect(validerCommentaire({ ecran: "Contrat", texte: "x", diffusion: "Sans SOLREM" }, ctx).ok).toBe(false);
    expect(validerCommentaire({ ecran: "Flux", texte: "  ", diffusion: "Sans SOLREM" }, ctx).ok).toBe(false);
    expect(validerCommentaire({ ecran: "Flux", texte: "x", diffusion: "Public" }, ctx).ok).toBe(false);
  });
});

describe("statuts", () => {
  it("transitions permises", () => {
    expect(transitionPermise("À valider", "Validé")).toBe(true);
    expect(transitionPermise("Validé", "Retiré")).toBe(true);
    expect(transitionPermise("Retiré", "Validé")).toBe(false);
    expect(transitionPermise("Validé", "Validé")).toBe(false);
  });
});
