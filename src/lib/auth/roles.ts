// Rôles et permissions (PASSATION.md § 3). Module pur : aucune dépendance serveur,
// donc testable. Toute vérification d'accès passe par can() côté serveur.

export const ROLES = ["admin", "pilotage", "prestataire", "lecture"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "consulter_suivis",
  "consulter_contrat",
  "exporter",
  "exporter_bilan", // bilan mensuel d'autosurveillance pour l'inspection : administratrice seule (décision du 09/12/2026)
  "saisir_passage",
  "planifier_passage",
  "deposer_rapport",
  "valider_prelevement",
  "corriger_saisie",
  "commenter_analyse",
  "ajouter_evenement", // journal d'exploitation : administratrice et pilotage (décision du 08/12/2026)
  "parametrer_bassin", // paramètres du bassin (écran Météo et débit) : administratrice et pilotage (décision du 09/12/2026)
  "gerer_comptes",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MATRICE: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS,
  // Pilotage PENA : planifie les passages de son personnel et saisit pour son compte les relevés
  // remis sur papier (restrictions appliquées dans passages-regles et saisie-regles) ; complète le journal.
  pilotage: ["consulter_suivis", "consulter_contrat", "exporter", "deposer_rapport", "planifier_passage", "saisir_passage", "ajouter_evenement", "parametrer_bassin"],
  prestataire: ["consulter_suivis", "saisir_passage", "planifier_passage", "deposer_rapport"],
  lecture: ["consulter_suivis"],
};

export function permissionsDuRole(role: string): Permission[] {
  return [...(MATRICE[role as Role] ?? [])];
}

export function can(role: string, permission: Permission): boolean {
  return permissionsDuRole(role).includes(permission);
}

export function isRole(valeur: unknown): valeur is Role {
  return typeof valeur === "string" && (ROLES as readonly string[]).includes(valeur);
}
