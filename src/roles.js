// Rôles et permissions de l'application (cf. PASSATION.md § 3).
// Source unique : toute vérification d'accès passe par can() ou requirePermission().

export const ROLES = Object.freeze({
  ADMIN: 'admin',              // Christel Lacome (CDL Expertises)
  PILOTAGE: 'pilotage',        // PENA : C. Desforges, S. Recrosio
  PRESTATAIRE: 'prestataire',  // SOLREM
  LECTURE: 'lecture',          // lecture seule
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

export const PERMISSIONS = Object.freeze({
  CONSULTER_SUIVIS: 'consulter_suivis',     // résultats, efficacité, flux, exploitation, passages, météo
  CONSULTER_CONTRAT: 'consulter_contrat',   // onglet Contrat
  EXPORTER: 'exporter',                     // exports PDF / données
  SAISIR_PASSAGE: 'saisir_passage',         // saisie mobile d'un passage
  PLANIFIER_PASSAGE: 'planifier_passage',   // planning des passages
  DEPOSER_RAPPORT: 'deposer_rapport',       // dépôt d'un rapport d'analyse (§ 5 bis)
  VALIDER_PRELEVEMENT: 'valider_prelevement', // « Validé CDL » après contrôle
  CORRIGER_SAISIE: 'corriger_saisie',       // corrections tracées
  COMMENTER_ANALYSE: 'commenter_analyse',   // commentaires signés, validation
  GERER_COMPTES: 'gerer_comptes',           // Admin : comptes, rôles, fin d'accès
});

const MATRICE = Object.freeze({
  [ROLES.ADMIN]: Object.values(PERMISSIONS),
  [ROLES.PILOTAGE]: [
    PERMISSIONS.CONSULTER_SUIVIS,
    PERMISSIONS.CONSULTER_CONTRAT,
    PERMISSIONS.EXPORTER,
    PERMISSIONS.DEPOSER_RAPPORT,
  ],
  [ROLES.PRESTATAIRE]: [
    PERMISSIONS.CONSULTER_SUIVIS,
    PERMISSIONS.SAISIR_PASSAGE,
    PERMISSIONS.PLANIFIER_PASSAGE,
    PERMISSIONS.DEPOSER_RAPPORT,
  ],
  [ROLES.LECTURE]: [
    PERMISSIONS.CONSULTER_SUIVIS,
  ],
});

/** Permissions accordées à un rôle. Rôle inconnu → aucune permission. */
export function permissionsDuRole(role) {
  return [...(MATRICE[role] ?? [])];
}

/** Vrai si le rôle possède la permission. */
export function can(role, permission) {
  return permissionsDuRole(role).includes(permission);
}
