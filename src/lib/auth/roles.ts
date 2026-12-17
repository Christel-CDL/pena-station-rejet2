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
  // Carnet de maintenance des équipements (décision du 16/12/2026) : administratrice, pilotage (pour le compte
  // de l'intervenant, fiche papier) et prestataires (SOLREM et personnel PENA de terrain).
  "saisir_maintenance",
  "deposer_rapport",
  "valider_prelevement",
  "corriger_saisie",
  "commenter_analyse",
  "ajouter_evenement", // journal d'exploitation : administratrice et pilotage (décision du 08/12/2026)
  "parametrer_bassin", // paramètres du bassin (écran Météo et débit) : administratrice et pilotage (décision du 09/12/2026)
  "gerer_comptes",
  // Reprise au journal des comptes rendus de l'app de suivi PENA (dossier ICPE) : administratrice seule (décision du 10/12/2026).
  "reprendre_suivi",
  // Contrat SOLREM (décisions du 09/12/2026) : dépôt de la situation par SOLREM, avis de l'administratrice,
  // décision finale du pilotage PENA (payeur). La consultation par un prestataire est en plus limitée à
  // l'organisation SOLREM (accesContrat) : les opérateurs terrain PENA ne voient pas le contrat.
  "deposer_situation",
  "aviser_situation",
  "decider_situation",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MATRICE: Record<Role, readonly Permission[]> = {
  // L'administratrice donne son avis sur les situations mais ne décide pas du bon à payer (pilotage PENA).
  admin: PERMISSIONS.filter((p) => p !== "decider_situation"),
  // Pilotage PENA : planifie les passages de son personnel et saisit pour son compte les relevés
  // remis sur papier (restrictions appliquées dans passages-regles et saisie-regles) ; complète le journal.
  pilotage: ["consulter_suivis", "consulter_contrat", "exporter", "deposer_rapport", "planifier_passage", "saisir_passage", "saisir_maintenance", "ajouter_evenement", "parametrer_bassin", "decider_situation"],
  prestataire: ["consulter_suivis", "saisir_passage", "saisir_maintenance", "planifier_passage", "deposer_rapport", "consulter_contrat", "deposer_situation"],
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

/** Organisation SOLREM (casse et espaces ignorés). */
export function estSolrem(organisation: string): boolean {
  return organisation.trim().toUpperCase().startsWith("SOLREM");
}

/**
 * Droits liés au contrat, organisation comprise : un prestataire n'y accède que s'il est de SOLREM
 * (le personnel PENA de surveillance a aussi le rôle prestataire, décision du 09/12/2026).
 */
export function accesContrat(u: { role: string; organisation: string }, p: "consulter_contrat" | "deposer_situation" | "aviser_situation" | "decider_situation"): boolean {
  if (!can(u.role, p)) return false;
  return u.role !== "prestataire" || estSolrem(u.organisation);
}
