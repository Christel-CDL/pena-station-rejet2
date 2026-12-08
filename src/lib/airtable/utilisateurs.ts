import "server-only";
import { listRecords } from "./client";
import { TABLES } from "./constants";
import { versUtilisateur } from "./utilisateurs-regles";

export type { Utilisateur } from "./utilisateurs-regles";

/**
 * Retrouve un utilisateur par e-mail (insensible à la casse) dans la table UTILISATEURS.
 * Relu à chaque appel, sans cache. Renvoie null si l'adresse est inconnue ou incomplète.
 */
export async function findUtilisateurByEmail(email: string) {
  const cherche = email.trim().toLowerCase();
  const enregistrements = await listRecords(TABLES.UTILISATEURS);
  for (const r of enregistrements) {
    const u = versUtilisateur(r.id, r.fields);
    if (u && u.email === cherche) return u;
  }
  return null;
}

/** Tous les comptes valides de la table UTILISATEURS (pour les listes d'intervenants). */
export async function listerUtilisateurs() {
  const enregistrements = await listRecords(TABLES.UTILISATEURS);
  return enregistrements.map((r) => versUtilisateur(r.id, r.fields)).filter((u) => u !== null);
}
