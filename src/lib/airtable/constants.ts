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
