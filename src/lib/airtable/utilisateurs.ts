import "server-only";
import type { Role } from "@/lib/auth/roles";

// Phase 0 : la table UTILISATEURS n'existe pas encore dans la base Airtable
// appn5Gtbi8ZiiSiLX. Tant qu'elle n'est pas créée et branchée, la recherche
// renvoie toujours null : personne ne peut se connecter (refus par défaut).

export type Utilisateur = {
  id: string;
  nom: string;
  email: string;
  organisation: string;
  role: Role;
  actif: boolean;
  finAcces: string | null;
};

export async function findUtilisateurByEmail(email: string): Promise<Utilisateur | null> {
  void email;
  return null;
}
