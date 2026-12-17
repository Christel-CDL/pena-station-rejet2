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
  HISTORIQUE: "fldTwXdjBq2dyNsMb", // créé le 09/12/2026 : création et modifications du compte, jamais réécrit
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
  POSTE_CONTRAT: "fldsQliDd244D0PnG", // lien POSTES (2.1, 2.2) : analyses du suivi SOLREM
  DEBIT_TRAITEMENT: "fldwFnB0tYusB5Wmm",
  VOLUME_24H: "fldFxBQmMdY08XqQp",
  OBSERVATIONS: "fld6zHNo10Ls2p4wU",
  VALIDE_CDL: "fldjGR3pNIBYHWOSB",
  DEVENIR: "fldSVywmOkaBHcLYt", // Rejeté au milieu / Recirculé vers le bassin / À confirmer (créé le 08/12/2026)
  // Validation dans l'application (créés le 09/12/2026) : date et compte, remplis par l'app.
  VALIDE_LE: "fldSphNpLsWfQyquz",
  VALIDE_PAR: "fldLjgy07mdHlMBsZ",
  // Dépôt d'un rapport dans l'application (créés le 09/12/2026) : PDF du laboratoire, compte et date.
  RAPPORT_PDF: "fldG0ZOT9l1Ld5hhr",
  DEPOSE_PAR: "fldf2XajYTTElanYN",
  DEPOSE_LE: "fldW6OjjagBmoMaTE",
  SOURCE: "fldvfbzw1qECwezYc",
} as const;

export const RESULTATS_FIELDS = {
  NOM: "fldh9f0twrlmaggSE",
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
  PRESENCE_SOLREM: "fldxvLAvlmcmvc8vb",
  COMMENTAIRE: "fldGyZSXZCxmQ5XfR", // compléments datés et signés, tous types (créé le 09/12/2026)
} as const;

// Exploitation (écran Exploitation).
export const TABLE_METEO = "tbleVvU0M08VjWlzj";
export const METEO_FIELDS = {
  JOUR: "fldpx36D2QzNQRcDF",
  DATE: "fldIZlKzjYlToBpZ9",
  PLUIE_MERIGNAC: "fldlGGt2GvBMvMqSu",
  PLUIE_SITE: "fldCxgXlq0bqzCN7n",
  PREVISION_J0: "fld67KT18nbX8TPgk", // prévision de la journée même, créé le 17/12/2026
  PREVISION_J1: "flduJ3fevfNQTcfZL",
  PREVISION_J2: "fldOrMT2oBzd6nkef",
  PREVISION_J3: "fldkPqhpoJUky98VN",
  SOURCE: "fldnJW3alXV4PcrYP",
} as const;

export const TABLE_EQUIPEMENTS = "tblrOLy9WVcVGsGsZ";
export const EQUIPEMENTS_FIELDS = {
  NOM: "fldSpXTPoqMzw8Ym8",
  QUANTITE: "fld66hTZvEi15FKRk",
  FONCTION: "fldV74z2Mr8j78yHe",
  PARAMETRE: "fldeLDZ6W4l13UEAL",
  DATE_POSE: "fldBhob0r7Fg0RW4O",
  ETALONNAGE: "fldkZSQMASAs7k2PA",
  ETAT: "fldv2ZTHGWGZg5kuf",
  CONSTAT: "fld0zrVa5iHfJs8Mz",
  POSTE: "fldXAAiXze5dpvD5T",
  // Carnet de maintenance (champs créés le 16/12/2026, décisions de C. Lacome).
  REPERE: "fld8FCZGLoexoi47t",
  NIVEAU: "fldoosjcnpInz8yOj",
  ENSEMBLE: "fldKLz4iga6taQuDf",
  LOCALISATION: "fldnZ1nqNhE8C31n3",
  RESPONSABLE: "fldEfPTJcz0OTCdH5",
  PERIODICITE_JOURS: "fldnDVYyNk9v8RiRc",
  ACTIF: "fld9JpRUEpkdLVEjU",
} as const;

// Carnet de maintenance des équipements (table créée le 16/12/2026, demande SOLREM du 15/12/2026).
export const TABLE_MAINTENANCES = "tbluxAfjiTTePMBxr";
export const MAINTENANCES_FIELDS = {
  LIBELLE: "fldqfp6rPojsakws8",
  DATE: "fldvrvYNSrJen0nCC",
  HEURE: "fldRtvoCuZDXBSjS2",
  EQUIPEMENT: "fldVOkNvK5zynnHNc",
  LOCALISATION: "fldEkPP5e7ToNnAEm", // lookup de l'équipement, lecture seule
  NATURE: "fldYT9kp09xDB3CPK",
  RESULTAT: "fldTyGd5LPJ3Fe8wb",
  VALEURS: "fldWNzzEqUljOOZhZ",
  OBSERVATIONS: "fldbEEFcmo4bbjCSe",
  ORGANISME: "fld6L62y7xH9gAFu4",
  OPERATEUR: "fldnkS1cJODzgkT9B",
  PIECES: "fldEpD7hg6DdzzjOg",
  SAISI_PAR: "fld1YSSJei4jnlRCc",
  ENREGISTRE_LE: "fldLXJHRdy72OKCGl",
  PASSAGE: "fldFjcxFqBENnIg0w",
  RELEVE: "fldH9I7iy74RVn5Rb",
  EVENEMENT: "fldoHilqwOe0B5XZV",
  ORIGINE: "fldnRP9IRLCQzLc5U",
  HISTORIQUE: "fldZ3N0OIo2ToWq4o",
  SUPPRIME_LE: "fldkN22auYKpyc2QH",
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

// Relevés d'exploitation : cible de la saisie terrain (champs heure → enregistré le créés le 08/12/2026).
export const RELEVES_FIELDS = {
  NOM: "fldHXNzPosdNOAQzB",
  DATE: "fldQpmOS4KQsnxqjn",
  HEURE: "fldRxZiC3Qk9meFvl",
  INDEX_COMPTEUR: "fldiPQMAOeMB7Ld5S",
  VOLUME_JOUR: "fldlWN9aLLYqRiANR",
  DEBIT: "fldxmHmZXtJ5i4ncp",
  HAUTEUR_BASSIN: "fldMD8WL2pkM6EnFp",
  PH_ENTREE: "fldVc9nPTHbTfsTie",
  PH_SORTIE: "fldfHCm11MQzsVYsz",
  COND_ENTREE: "fldTW2pziYE3fWAKE",
  COND_SORTIE: "fldNLEqwalZvJqdKT",
  TEMP_ENTREE: "fld54zmE2nQyTanZH",
  TEMP_SORTIE: "fldXqQ0KLjOilhHoZ",
  TURB_ENTREE: "fldqUHqmCusDG0WlM",
  TURB_SORTIE: "fldpF8pytbYbEEZtt",
  ETAT_REJET: "fld1onScSQkndyrvP",
  ECHANTILLONS: "fld2X7eeCFM67ixfb",
  REF_ECHANTILLONS: "fld9QLcRFbB3fBHUF",
  AUTEUR: "fldcR3dALS5IjHOXm",
  ORGANISME: "fldBtBzaAkMsUYzzI",
  ORIGINE: "fldb6FOZ2gi4I8eni",
  OBSERVATIONS: "fldNkynaecjbGnyGl",
  VALIDE_CDL: "fldtuKLy9PpZs2IEt",
  PASSAGES: "fldUdD4NNRIwmXtu9",
  SAISI_PAR: "fld0ZGijbCPyD49xc",
  // Correction par l'administratrice dans l'application (champs créés le 08/12/2026).
  HISTORIQUE_CORRECTIONS: "fldPR3uEHCPzqXWYm",
  CORRIGE_LE: "fldgbRrzGCZOfK3aX",
  // Suppression par l'administratrice (créé le 09/12/2026) : le relevé est conservé dans Airtable mais ignoré partout dans l'app.
  SUPPRIME_LE: "fldKvl0kmuXbHvarw",
  // Hauteur de boues et couche d'hydrocarbures en cm (créés le 09/12/2026, jamais remplis) : abandonnés le 10/12/2026,
  // il n'existe ni mesure ni seuil de vidange. Champs conservés dans Airtable, plus lus ni écrits par l'app :
  // fldHanJBhDqxrUwbs (boues), fldkbujRvxDIyw0k7 (hydrocarbures).
  // Voyants du coffret d'alarme Labkotec idSET-34 (Vert, Rouge ; vide = non relevé) et pluviomètre manuel (créés le 10/12/2026).
  VOYANT_BOUES: "fldzsYbFPGS8dGV3D",
  VOYANT_HC: "fldexFNz17HT2JsG7",
  PLUIE: "fld7zEWo3FP4IgkjR",
  // Compte rendu du passage (créé le 17/12/2026) : actions cochées et texte de l'intervenant, obligatoire en saisie.
  COMPTE_RENDU: "fldvDEHdmYdwE1R6Y",
} as const;

// Commentaires d'analyse signés (table créée le 08/12/2026).
export const TABLE_COMMENTAIRES = "tblm4fJizANHxDVLQ";
export const COMMENTAIRES_FIELDS = {
  TITRE: "fldl80cBGuCDgwWpo",
  ECRAN: "fld3Aus2HTPXTcbG2",
  TEXTE: "fldWVMFBUTWwPM5XI",
  REDIGE_PAR: "fldcsEBS1y9xjofkd",
  DATE: "fldz7Mlpr2jxxmD6m",
  STATUT: "fld1qcWpo2OH7hzPd",
  DIFFUSION: "fldipdRZfD7v4tcus",
  VALIDE_LE: "fldupRp4xm7WcW8Ex",
  SAISI_PAR: "fldFiNiJxhztluAno",
} as const;

// Paramètres du bassin (table créée le 09/12/2026), renseignés dans l'app par l'administratrice ou le pilotage.
export const TABLE_PARAMETRES_BASSIN = "tblnOe5k9sDQIrOe6";
export const PARAMETRES_BASSIN_FIELDS = {
  CLE: "fldWwHIgO3ppCU86Q",
  LIBELLE: "fldpc66ZookURRcfs",
  VALEUR: "fldFpXULO1h6bmaGz",
  UNITE: "fld9bgHNrf0RChwu3",
  SOURCE: "fldUZfaTJ14aexsGt",
  MODIFIE_LE: "fldae6M1So7GqUgL5",
  MODIFIE_PAR: "fldYNy5v98CEEdOg2",
  HISTORIQUE: "fldRKpSsuJMlnnQlI",
} as const;

// Tables du contrat SOLREM (onglet Contrat, décisions du 09/12/2026 ; docs/airtable-schema.md).
export const TABLES_CONTRAT = {
  POSTES: "tblRMY3WmsnwBC1L8",
  SITUATIONS: "tblyofkdgSgfCdJS0",
  ENGAGEMENTS: "tblRV34BBtu5Zkacc",
  PLANNING: "tblR0O9IHtyY8GrqL",
  LIGNES: "tblV0UNeOvhiqdKEi",
  REPORTINGS: "tbloqPp3ueXMUkbtm", // créée le 17/12/2026 : reporting SOLREM intersituation, une ligne par version
} as const;

export const POSTES_FIELDS = {
  POSTE: "fldYm95ADV4qruYRM",
  LIBELLE: "fldIAZ3pR1z3ZqCwT",
  CHAPITRE: "fldO2H3tvUG7wt5Xc",
  UNITE: "fldxJ9T65tgPQD7hf",
  QUANTITE: "fldDXJCNiBKLkOs4T",
  PRIX_UNITAIRE: "fldRllKIAhDZPZnld",
  MONTANT: "fldsCcl17AY0bKbiT",
  POUR_MEMOIRE: "fldcFqXvCsp7pHjcy",
  CUMUL_FACTURE: "fldgmYhHIonFzpm3w",
} as const;

// Lignes de situation : une par poste facturé (saisies par SOLREM au dépôt depuis le 17/12/2026).
export const LIGNES_FIELDS = {
  LIGNE: "fldJD3ghSYbzCulTb",
  AVANCEMENT: "flddEykgnY1N7nny4", // pourcentage de la situation (fraction : 0,6 = 60 %), forfaits
  MONTANT_HT: "fldOn9KF7R5nc6XLx",
  OBSERVATION: "fldJ3SezIBfoCG5v7",
  SITUATION: "fldREUDeezejpwIbC",
  POSTE: "fldcx8QqFS4r8lw8h",
  QUANTITE: "fldROoAwshD4ei1JL", // créé le 17/12/2026 : postes à l'unité (mois, jours)
} as const;

// Reporting SOLREM intersituation (table créée le 17/12/2026, décision de C. Lacome) : remplie par l'app seulement.
export const REPORTINGS_FIELDS = {
  LIBELLE: "fldWDZUrw60rRIShU",
  SITUATION: "fldkJNQkF1RONVym4",
  VERSION: "fldWr8ZJkifhahzEO",
  DEBUT: "fldBGjalRUyg10pBN",
  FIN: "fldnV79AzvvVt27EG",
  GENERE_LE: "fldurO3JeWLjrPaCW",
  STATUT: "fldkCn5St1zptNr45",
  CONTENU: "fldQwAYo5MgxBVv6A",
  CONTROLES: "fldyprnqU726cXyPN",
  REPONSE_LE: "fldiO6Ufj2HsBlt9H",
  REPONDU_PAR: "fldBCxWLDt92CRdue",
  CORRECTIONS: "fldYtggNsbUljKsie",
  HISTORIQUE: "fldBV3pgbsCbQYKk4",
} as const;

export const SITUATIONS_FIELDS = {
  NOM: "fldZo78I421qnCChN",
  DATE: "fldl4eS87WoFppSue",
  MONTANT_HT: "fldzn4NlvZwT08wpS",
  TVA: "fldOYCRnnuQsH1dFN",
  MONTANT_TTC: "fld7G2LDr4c1aVTHE",
  BON_A_PAYER: "fldwqEuQRwDVcGbtW", // décision finale du pilotage PENA
  OBSERVATIONS_CDL: "flds8wEf0cGI39dV8", // commentaire de l'avis de l'administratrice
  SOURCE: "fld8GA75JQjKotZMG",
  TOTAL_LIGNES: "fldkkeQjSgUzu3fvC",
  PDF: "fld3ylFsF2Qh0obYL",
  DEPOSEE_PAR: "fldAtIwt7KhOHYdnI",
  DEPOSEE_LE: "fldjkkL2WDaY02D4G",
  AVIS_CDL: "fldMQVrflF0jnsQfQ",
  AVIS_LE: "fldlFoJ9W90BkBMGh",
  DECIDE_PAR: "fldedEo0eP9KtLxsg",
  DECISION_LE: "fld1KF81PbeBpvPk5",
  MOTIF_DECISION: "fldVhn1L5upl8XTjw",
  HISTORIQUE: "fld9bYzaMo4c4PskK",
} as const;

export const ENGAGEMENTS_FIELDS = {
  NOM: "fldy9DD88mEDlKPdI",
  TYPE: "fldQjBM2kJi6nQN49",
  PREVU: "fldTRPnEiDgUkQoSi",
  REALISE: "fldp4MDPfLSsFFPI7",
  STATUT: "fldK9sbqJWXMrjRia",
  DATE_CONSTAT: "fld2ugIFMfFsjPl8v",
  QUANTITE_PREVUE: "fldvLe2ryKmWhUQPc",
  UNITE: "fldHkQhUWVAMEdJm9",
  QUANTITE_REALISEE: "fldu42QsDji3WqvJf",
  POSTES: "fldyfcyCkTq7PC8oZ",
} as const;

export const PLANNING_FIELDS = {
  JALON: "fldDuVfRO7TeAjG6Y",
  DEBUT_PREVU: "fldqsjkShmvp8x2R1",
  FIN_PREVUE: "fldB5ZnuOYlDKbDq2",
  DEBUT_RECALE: "fldS7pqYzh9Yyybre",
  FIN_RECALEE: "fldBMBsr39WAvANct",
  DEBUT_REEL: "fldCOBqvefMMBlTuI",
  FIN_REELLE: "fldkwLDdzbCzF2TwQ",
  CAUSE: "fldGToZVYXoliKgxW",
  STATUT: "fldeu72A8hR08k1O4",
  POSTES: "fld9ohKZ8goIqNtad",
} as const;
