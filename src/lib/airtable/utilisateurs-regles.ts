// Conversion d'un enregistrement UTILISATEURS en objet métier. Module pur, testable.
import { isRole, type Role } from "@/lib/auth/roles";
import { UTILISATEURS_FIELDS as F } from "./constants";

export type Utilisateur = {
  id: string;
  nom: string;
  email: string;
  organisation: string;
  role: Role;
  actif: boolean;
  finAcces: string | null;
};

/**
 * Renvoie null si l'enregistrement est incomplet ou si le rôle est inconnu :
 * refus par défaut, un compte mal saisi ne doit jamais ouvrir l'accès.
 */
export function versUtilisateur(id: string, champs: Record<string, unknown>): Utilisateur | null {
  const email = typeof champs[F.EMAIL] === "string" ? (champs[F.EMAIL] as string).trim().toLowerCase() : "";
  const role = champs[F.ROLE];
  if (!email || !isRole(role)) return null;
  const fin = typeof champs[F.FIN_ACCES] === "string" ? (champs[F.FIN_ACCES] as string) : null;
  return {
    id,
    nom: typeof champs[F.NOM] === "string" ? (champs[F.NOM] as string) : "",
    email,
    organisation: typeof champs[F.ORGANISATION] === "string" ? (champs[F.ORGANISATION] as string) : "",
    role,
    actif: champs[F.STATUT] === "Actif",
    finAcces: fin,
  };
}
