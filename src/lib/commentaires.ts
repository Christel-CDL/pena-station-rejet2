// Commentaires d'analyse : évolutifs, signés (auteur, date, statut), toujours affichés à part des règles
// réglementaires (PASSATION.md, § principes). Seule l'administratrice crée, valide ou retire un commentaire.
// Règles pures, testées.
import { COMMENTAIRES_FIELDS as F } from "@/lib/airtable/constants";

// Écrans qui affichent les commentaires (décision du 09/12/2026). Un commentaire rattaché à un autre écran
// reste dans Airtable mais n'est plus affiché.
export const ECRANS = ["Vue d'ensemble", "Résultats", "Efficacité"] as const;
export type Ecran = (typeof ECRANS)[number];
export const STATUTS_COMMENTAIRE = ["À valider", "Validé", "Retiré"] as const;
export type StatutCommentaire = (typeof STATUTS_COMMENTAIRE)[number];
export const DIFFUSIONS = ["Sans SOLREM", "Tous les comptes"] as const;
export type Diffusion = (typeof DIFFUSIONS)[number];

export type Commentaire = {
  id: string;
  titre: string;
  ecran: Ecran;
  texte: string;
  redigePar: string;
  date: string;
  statut: StatutCommentaire;
  diffusion: Diffusion;
  valideLe: string;
};

const t = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");
const dans = <T extends string>(liste: readonly T[], v: string): T | null => ((liste as readonly string[]).includes(v) ? (v as T) : null);

/** Enregistrement incomplet ou hors listes : écarté (rien n'est affiché plutôt qu'un commentaire mal qualifié). */
export function versCommentaire(id: string, c: Record<string, unknown>): Commentaire | null {
  const ecran = dans(ECRANS, t(c[F.ECRAN]));
  const statut = dans(STATUTS_COMMENTAIRE, t(c[F.STATUT]));
  const texte = t(c[F.TEXTE]).trim();
  const date = t(c[F.DATE]);
  if (!ecran || !statut || !texte || !date) return null;
  return {
    id,
    titre: t(c[F.TITRE]).trim(),
    ecran,
    texte,
    redigePar: t(c[F.REDIGE_PAR]).trim() || "Auteur non indiqué",
    date,
    statut,
    // Diffusion absente : la plus restrictive.
    diffusion: dans(DIFFUSIONS, t(c[F.DIFFUSION])) ?? "Sans SOLREM",
    valideLe: t(c[F.VALIDE_LE]),
  };
}

export type Lecteur = { role: string; organisation: string };

/**
 * Visibilité (décision du 09/12/2026) : l'administratrice, le pilotage et le prestataire voient les commentaires
 * à valider (signalés comme tels) et validés ; la lecture seule, les seuls commentaires validés. Pour tout compte
 * autre que l'administratrice, un commentaire diffusé « Sans SOLREM » est caché si son organisation est SOLREM.
 * Un commentaire retiré n'est plus affiché (il reste dans Airtable).
 */
export const ROLES_VOYANT_A_VALIDER = ["admin", "pilotage", "prestataire"] as const;

export function estVisible(c: Commentaire, lecteur: Lecteur): boolean {
  if (c.statut === "Retiré") return false;
  if (lecteur.role === "admin") return true;
  if (c.statut === "À valider" && !(ROLES_VOYANT_A_VALIDER as readonly string[]).includes(lecteur.role)) return false;
  return c.diffusion === "Tous les comptes" || !lecteur.organisation.toLowerCase().includes("solrem");
}

/** Commentaires d'un écran visibles par ce compte, du plus récent au plus ancien. */
export function commentairesDe(cs: Commentaire[], ecran: Ecran, lecteur: Lecteur): Commentaire[] {
  return cs.filter((c) => c.ecran === ecran && estVisible(c, lecteur)).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export type NouveauCommentaire = { titre: string; ecran: Ecran; texte: string; redigePar: string; date: string; diffusion: Diffusion };

/**
 * Contrôle du formulaire. La signature est construite côté serveur à partir du compte connecté :
 * « Nom » ou, si le texte a été rédigé par l'assistant, « Claude (assistant IA) pour Nom ». Statut initial : à valider.
 */
export function validerCommentaire(
  brut: Record<string, string>,
  ctx: { aujourdhui: string; nomAuteur: string },
): { ok: true; valeur: NouveauCommentaire } | { ok: false; erreur: string } {
  const ecran = dans(ECRANS, brut.ecran ?? "");
  if (!ecran) return { ok: false, erreur: "Écran inconnu." };
  const texte = (brut.texte ?? "").trim().slice(0, 4000);
  if (!texte) return { ok: false, erreur: "Le commentaire est vide." };
  const diffusion = dans(DIFFUSIONS, brut.diffusion ?? "");
  if (!diffusion) return { ok: false, erreur: "Choisissez la diffusion." };
  const nom = ctx.nomAuteur.trim() || "compte sans nom";
  const redigePar = brut.redaction === "assistant" ? `Claude (assistant IA) pour ${nom}` : nom;
  return { ok: true, valeur: { titre: (brut.titre ?? "").trim().slice(0, 200), ecran, texte, redigePar, date: ctx.aujourdhui, diffusion } };
}

/** Transitions permises : à valider → validé ou retiré ; validé → retiré ou à valider (réexamen) ; retiré → à valider. */
export function transitionPermise(de: StatutCommentaire, vers: StatutCommentaire): boolean {
  const permis: Record<StatutCommentaire, StatutCommentaire[]> = {
    "À valider": ["Validé", "Retiré"],
    Validé: ["Retiré", "À valider"],
    Retiré: ["À valider"],
  };
  return permis[de].includes(vers);
}
