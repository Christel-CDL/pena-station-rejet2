// Identifiants Airtable de la base « PENA Métaux – Suivi traitement rejet 2 ».
// Toujours adresser les champs par ID (jamais par nom) : voir docs/airtable-schema.md.
export const BASE_ID = "appn5Gtbi8ZiiSiLX";

export const TABLES = {
  UTILISATEURS: "tbl71ipJDEZ6IjBHJ",
} as const;

export const UTILISATEURS_FIELDS = {
  EMAIL: "fldznfKdUXh6TZdS3",
  NOM: "fldDQaMSCilRm5zYc",
  ORGANISATION: "fldH25gCNurh39mb7",
  ROLE: "fldXTQ6EKOIKVSPXQ",
  STATUT: "fldWhDZVWae564Qhx",
  FIN_ACCES: "fld4nUoTQyGDIlBhe",
} as const;

// Tables de mesure (docs/airtable-schema.md).
export const TABLES_MESURE = {
  PRELEVEMENTS: "tblfYCkleThIjB561",
  RESULTATS: "tbl830n0sDuNb4DDM",
  PARAMETRES: "tblPTP1WvM3nJeXnt",
  SEUILS: "tblrtqMhmQB729vqX",
  RELEVES: "tbl5W2VKd0w2URv1o",
  JOURNAL: "tblAC67rgxLywTdNt",
} as const;

export const PRELEVEMENTS_FIELDS = {
  NOM: "fldWI1fOU291WrY0S",
  DATE: "fldXcSo6UlomGAT2g",
  REJET: "fldphG9cDx9rotESj",
  POINT: "fldXp1QNWgg0hymQw",
  TYPE: "fldPXaGE27TFS0SXF",
  CADRE: "fld8huOn6mpFHjlJA",
  LABORATOIRE: "fldJIdxNSoZ5ampsg",
  NUMERO_RAPPORT: "fldptjLg61tioOgjH",
  DEBIT_TRAITEMENT: "fldwFnB0tYusB5Wmm",
  VOLUME_24H: "fldFxBQmMdY08XqQp",
  OBSERVATIONS: "fld6zHNo10Ls2p4wU",
  VALIDE_CDL: "fldjGR3pNIBYHWOSB",
  DEVENIR: "fldSVywmOkaBHcLYt", // Rejeté au milieu / Recirculé vers le bassin / À confirmer (créé le 08/12/2026)
} as const;

export const RESULTATS_FIELDS = {
  VALEUR_RAPPORTEE: "fldcWIpDxhXeLgW2h",
  VALEUR: "fldo7bQucMjJ9VOFw",
  INFERIEUR_LQ: "fld8voEnTFgduk9Nm",
  LQ: "fldZbfFd2V0NtnKYV",
  UNITE: "fldGQxP15KTRRCfUE",
  PRELEVEMENT: "fldubeyNTHa4jdlqp",
  PARAMETRE: "fld4oCZTbZkWkiTS3",
} as const;

export const PARAMETRES_FIELDS = {
  NOM: "fldceE15Hi6JsOuhk",
  SYMBOLE: "fldfrm7SCctVIyp5f",
  UNITE: "fldHZNH7Uoop9mWLQ",
  FAMILLE: "fldUQvgJDGMk9zZUN",
  SUIVI_ARRETE: "fldpUdmZBNbQT7lG4",
} as const;

export const SEUILS_FIELDS = {
  REFERENTIEL: "fld9RXqJcN26L29lN",
  CONC_MAX: "fldMjw8Ujaizc8rOB",
  CONC_MIN: "fldVpengC2u4cIXzW",
  UNITE: "fldminPAcVDeKGsj2",
  FLUX_MAX_GJ: "fldEikSGPKmc0DtM9",
  SOURCE: "fldrHteothB3ofvhz",
  STATUT: "fldeB20sNbueynkyN",
  PARAMETRE: "fldIUzGkI7iygsnoF",
} as const;

export const JOURNAL_FIELDS = {
  TITRE: "fldjOzEW34IUBk3oV",
  DATE: "fldfJcUxaBNVHxaox",
  TYPE: "fldkobkl0XLCWj9EK",
  DESCRIPTION: "fldooSv4qGlTQhuUV",
  INCIDENCE: "fldvMFjRy2DBGrOPB",
  STATUT: "fldBQH1WNYlU0BXjU",
  SOURCE: "fldFCEXHB5cmauA5z",
} as const;

// Planning des passages (créée le 08/12/2026).
export const TABLE_PASSAGES = "tblE2pNZ8kYx8SyWI";
export const PASSAGES_FIELDS = {
  LIBELLE: "fldFGeXvRxn3lZJ7U",
  DATE: "fldpuZRJ44ilihELs",
  CRENEAU: "fld1S1DPrSOgqygkl",
  INTERVENANT: "fldqJ5VhUqN4mABQp",
  MOTIF: "fld0M8hnrnj591ull",
  STATUT: "fldmnWuYnmcPsFDuC",
  IMPREVU: "fldi3XivgVB2SpXxB",
  PLANIFIE_PAR: "fldLALg7wFgsAZew1",
  RELEVE: "fldKFh4i1GI7xDmKI",
  OBSERVATIONS: "fldvA7F0wEz7oXm04",
} as const;
