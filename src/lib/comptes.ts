// Administration des comptes (maquette Admin.dc.html) : règles pures, testées.
// Seule l'administratrice gère les comptes (droit gerer_comptes, revérifié dans chaque action).
// Principes : pas de suppression (un compte se suspend : ses saisies restent signées), pas de création ni de
// modification d'un compte administrateur depuis l'app (pas d'élévation de droits par l'interface),
// l'adresse e-mail, identifiant de connexion, ne se modifie pas (créer un nouveau compte).
import { accesActif } from "@/lib/auth/acces";
import type { Role } from "@/lib/auth/roles";
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { dateLongue } from "@/lib/format";

export const ROLES_ATTRIBUABLES = ["prestataire", "pilotage", "lecture"] as const satisfies readonly Role[];
export type RoleAttribuable = (typeof ROLES_ATTRIBUABLES)[number];

export const LIBELLES_ROLE: Record<Role, string> = {
  admin: "Administratrice",
  pilotage: "Pilotage (PENA)",
  prestataire: "Prestataire (SOLREM ou surveillance PENA)",
  lecture: "Lecture seule",
};

/** Ce que voit et fait chaque rôle (état du 09/12/2026, voir src/lib/auth/roles.ts). */
export const DROITS_ROLE: Record<Role, string> = {
  prestataire: "Saisie de ses passages et planning ; consultation de tous les suivis (résultats, efficacité, flux, exploitation, météo). Pas de contrat ni d'export.",
  pilotage: "Tous les suivis, onglet Contrat, exports ; planifie les passages du personnel PENA, saisit les fiches de terrain papier, complète le journal et les paramètres du bassin.",
  lecture: "Suivis seulement, sans contrat, export ni saisie ; ne voit que les commentaires d'analyse validés.",
  admin: "Tout, plus les comptes, les corrections de saisie, la validation des prélèvements et les commentaires d'analyse.",
};

export const ORGANISATIONS_PROPOSEES = ["SOLREM", "PENA Métaux", "CDL Expertises"] as const;
export const STATUTS_COMPTE = ["Actif", "Suspendu"] as const;
export type StatutCompte = (typeof STATUTS_COMPTE)[number];

export type Validite = { libelle: string; expire: boolean };

/** « Permanent », « Jusqu'au jj/mm/aaaa » ou « Expiré le … » (la date de fin est incluse). */
export function validite(finAcces: string | null, maintenant: Date = new Date()): Validite {
  if (!finAcces) return { libelle: "Permanent", expire: false };
  return accesActif(finAcces, maintenant) ? { libelle: `Jusqu'au ${dateLongue(finAcces)}`, expire: false } : { libelle: `Expiré le ${dateLongue(finAcces)}`, expire: true };
}

/** Comptes triés : actifs d'abord, puis par rôle et par nom. */
export function trierComptes(us: Utilisateur[]): Utilisateur[] {
  const rang: Record<string, number> = { admin: 0, pilotage: 1, prestataire: 2, lecture: 3 };
  return [...us].sort((a, b) => Number(b.actif) - Number(a.actif) || (rang[a.role] ?? 9) - (rang[b.role] ?? 9) || a.nom.localeCompare(b.nom, "fr"));
}

function dateValide(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
}

export type Erreur = { champ: string; message: string };
export type NouveauCompte = { nom: string; email: string; organisation: string; role: RoleAttribuable; finAcces: string | null; inviter: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const texte = (v: string | undefined, max: number) => (v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

function controlerCommun(brut: Record<string, string>, aujourdhui: string, erreurs: Erreur[]) {
  const nom = texte(brut.nom, 120);
  if (nom.length < 2) erreurs.push({ champ: "nom", message: "Indiquez le nom (prénom et nom, ou fonction pour un remplaçant)." });
  const organisation = texte(brut.organisation, 120);
  if (organisation.length < 2) erreurs.push({ champ: "organisation", message: "Indiquez l'organisation (SOLREM, PENA Métaux…)." });
  const role = (ROLES_ATTRIBUABLES as readonly string[]).includes(brut.role ?? "") ? (brut.role as RoleAttribuable) : null;
  if (!role) erreurs.push({ champ: "role", message: "Choisissez un rôle : prestataire, pilotage ou lecture seule." });
  const fin = (brut.finAcces ?? "").trim();
  let finAcces: string | null = null;
  if (fin) {
    if (!dateValide(fin)) erreurs.push({ champ: "finAcces", message: "Date de fin d'accès invalide." });
    else if (fin < aujourdhui) erreurs.push({ champ: "finAcces", message: "La fin d'accès ne peut pas être passée : suspendez plutôt le compte." });
    else finAcces = fin;
  }
  return { nom, organisation, role, finAcces };
}

/** Création : nom, adresse unique (insensible à la casse), organisation, rôle hors administrateur, fin d'accès facultative. */
export function validerNouveauCompte(
  brut: Record<string, string>,
  ctx: { aujourdhui: string; existants: { email: string }[] },
): { ok: true; valeur: NouveauCompte } | { ok: false; erreurs: Erreur[] } {
  const erreurs: Erreur[] = [];
  const c = controlerCommun(brut, ctx.aujourdhui, erreurs);
  const email = (brut.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) erreurs.push({ champ: "email", message: "Adresse e-mail invalide." });
  else if (ctx.existants.some((u) => u.email.trim().toLowerCase() === email)) erreurs.push({ champ: "email", message: "Un compte existe déjà avec cette adresse : modifiez-le plutôt." });
  if (erreurs.length > 0 || !c.role) return { ok: false, erreurs };
  return { ok: true, valeur: { nom: c.nom, email, organisation: c.organisation, role: c.role, finAcces: c.finAcces, inviter: brut.inviter === "on" } };
}

export type ModificationCompte = { nom: string; organisation: string; role: RoleAttribuable; statut: StatutCompte; finAcces: string | null };
export type Changement = { libelle: string; avant: string; apres: string };

/**
 * Modification d'un compte existant. Refusée pour un compte administrateur et pour son propre compte
 * (ni élévation, ni perte d'accès de l'administratrice par erreur). Renvoie les seuls changements.
 */
export function validerModification(
  brut: Record<string, string>,
  avant: Utilisateur,
  ctx: { aujourdhui: string; moiId: string },
): { ok: true; valeur: ModificationCompte; changements: Changement[] } | { ok: false; erreurs: Erreur[] } {
  if (avant.role === "admin" || avant.id === ctx.moiId) {
    return { ok: false, erreurs: [{ champ: "role", message: "Un compte administrateur ne se modifie pas depuis l'application." }] };
  }
  const erreurs: Erreur[] = [];
  const c = controlerCommun(brut, ctx.aujourdhui, erreurs);
  // Une fin d'accès déjà passée et inchangée reste admise (compte expiré que l'on modifie pour autre chose).
  if (erreurs.some((e) => e.champ === "finAcces") && (brut.finAcces ?? "").trim() === (avant.finAcces ?? "")) {
    erreurs.splice(erreurs.findIndex((e) => e.champ === "finAcces"), 1);
    c.finAcces = avant.finAcces;
  }
  const statut = (STATUTS_COMPTE as readonly string[]).includes(brut.statut ?? "") ? (brut.statut as StatutCompte) : null;
  if (!statut) erreurs.push({ champ: "statut", message: "Choisissez un statut." });
  if (erreurs.length > 0 || !c.role || !statut) return { ok: false, erreurs };

  const v: ModificationCompte = { nom: c.nom, organisation: c.organisation, role: c.role, statut, finAcces: c.finAcces };
  const fin = (d: string | null) => (d ? dateLongue(d) : "aucune");
  const changements: Changement[] = [];
  if (v.nom !== avant.nom) changements.push({ libelle: "Nom", avant: avant.nom || "(vide)", apres: v.nom });
  if (v.organisation !== avant.organisation) changements.push({ libelle: "Organisation", avant: avant.organisation || "(vide)", apres: v.organisation });
  if (v.role !== avant.role) changements.push({ libelle: "Rôle", avant: avant.role, apres: v.role });
  const statutAvant: StatutCompte = avant.actif ? "Actif" : "Suspendu";
  if (v.statut !== statutAvant) changements.push({ libelle: "Statut", avant: statutAvant, apres: v.statut });
  if (v.finAcces !== avant.finAcces) changements.push({ libelle: "Fin d'accès", avant: fin(avant.finAcces), apres: fin(v.finAcces) });
  if (changements.length === 0) return { ok: false, erreurs: [{ champ: "nom", message: "Rien n'a changé." }] };
  return { ok: true, valeur: v, changements };
}

/** Lignes d'historique, sans adresse e-mail ni téléphone. */
export function ligneCreation(aujourdhui: string, admin: string, c: NouveauCompte): string {
  return `${dateLongue(aujourdhui)}, compte créé par ${admin || "l'administratrice"} : rôle ${c.role}, fin d'accès ${c.finAcces ? dateLongue(c.finAcces) : "aucune"}${c.inviter ? ", invitation demandée" : ""}.`;
}

export function ligneModification(aujourdhui: string, admin: string, changements: Changement[]): string {
  return `${dateLongue(aujourdhui)}, modifié par ${admin || "l'administratrice"} : ${changements.map((c) => `${c.libelle} ${c.avant} → ${c.apres}`).join(" ; ")}.`;
}

export function historiqueComplete(ancien: string, ligne: string): string {
  return ancien.trim() ? `${ancien.trim()}\n${ligne}` : ligne;
}
