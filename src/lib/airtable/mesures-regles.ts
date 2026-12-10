// Conversion des enregistrements Airtable (API REST, champs par ID) en types de l'app.
// Fonctions pures, testées : aucune donnée n'est inventée, un champ vide reste null.
import { JOURNAL_FIELDS as J, PARAMETRES_FIELDS as PA, PRELEVEMENTS_FIELDS as P, RESULTATS_FIELDS as R, SEUILS_FIELDS as S } from "./constants";
import { REFERENTIELS, versMgL, type Mesure, type Referentiel, type Seuil } from "@/lib/conformite/regles";

type Champs = Record<string, unknown>;

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const nombreOuNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const liens = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export type Devenir = "Rejeté au milieu" | "Recirculé vers le bassin" | "À confirmer" | "";

export type Prelevement = {
  id: string;
  nom: string;
  date: string; // AAAA-MM-JJ
  rejet: string;
  point: string;
  type: string;
  cadre: string;
  laboratoire: string;
  numeroRapport: string;
  debitM3h: number | null;
  volume24h: number | null;
  observations: string;
  valide: boolean;
  devenir: Devenir;
  rapportPdf?: { url: string; nom: string } | null; // PDF déposé dans l'application (lien temporaire Airtable)
};

function premierPdf(v: unknown): { url: string; nom: string } | null {
  if (!Array.isArray(v)) return null;
  const a = v.find((x) => x && typeof x === "object" && typeof (x as { url?: unknown }).url === "string") as { url: string; filename?: unknown } | undefined;
  return a ? { url: a.url, nom: typeof a.filename === "string" ? a.filename : "rapport.pdf" } : null;
}

export function versPrelevement(id: string, c: Champs): Prelevement | null {
  const date = texte(c[P.DATE]);
  if (!date) return null;
  const devenir = texte(c[P.DEVENIR]);
  return {
    id,
    nom: texte(c[P.NOM]),
    date,
    rejet: texte(c[P.REJET]),
    point: texte(c[P.POINT]),
    type: texte(c[P.TYPE]),
    cadre: texte(c[P.CADRE]),
    laboratoire: texte(c[P.LABORATOIRE]),
    numeroRapport: texte(c[P.NUMERO_RAPPORT]),
    debitM3h: nombreOuNull(c[P.DEBIT_TRAITEMENT]),
    volume24h: nombreOuNull(c[P.VOLUME_24H]),
    observations: texte(c[P.OBSERVATIONS]),
    valide: c[P.VALIDE_CDL] === true,
    devenir: (["Rejeté au milieu", "Recirculé vers le bassin", "À confirmer"].includes(devenir) ? devenir : "") as Devenir,
    rapportPdf: premierPdf(c[P.RAPPORT_PDF]),
  };
}

export type Resultat = { id: string; prelevementId: string; parametreId: string; mesure: Mesure };

export function versResultat(id: string, c: Champs): Resultat | null {
  const prelevementId = liens(c[R.PRELEVEMENT])[0];
  const parametreId = liens(c[R.PARAMETRE])[0];
  if (!prelevementId || !parametreId) return null;
  const unite = texte(c[R.UNITE]);
  const valeur = nombreOuNull(c[R.VALEUR]);
  const lq = nombreOuNull(c[R.LQ]);
  // Stockage normalement en mg/L ; conversion défensive si une saisie est restée en µg/L.
  const uniteStockee = unite === "µg/L" || unite === "ug/L" ? "mg/L" : unite;
  return {
    id,
    prelevementId,
    parametreId,
    mesure: {
      valeur: valeur === null ? null : versMgL(valeur, unite),
      inferieurLQ: c[R.INFERIEUR_LQ] === true,
      lq: lq === null ? null : versMgL(lq, unite),
      unite: uniteStockee,
      valeurRapportee: texte(c[R.VALEUR_RAPPORTEE]),
    },
  };
}

export type Parametre = { id: string; nom: string; symbole: string; unite: string; famille: string; suiviArrete: boolean };

export function versParametre(id: string, c: Champs): Parametre | null {
  const nom = texte(c[PA.NOM]);
  if (!nom) return null;
  return {
    id,
    nom,
    symbole: texte(c[PA.SYMBOLE]) || nom,
    unite: texte(c[PA.UNITE]),
    famille: texte(c[PA.FAMILLE]),
    suiviArrete: c[PA.SUIVI_ARRETE] === true,
  };
}

export type SeuilEnregistre = { parametreId: string; referentiel: Referentiel; seuil: Seuil };

export function versSeuil(c: Champs): SeuilEnregistre | null {
  const referentiel = texte(c[S.REFERENTIEL]);
  const parametreId = liens(c[S.PARAMETRE])[0];
  if (!parametreId || !(REFERENTIELS as readonly string[]).includes(referentiel)) return null;
  return {
    parametreId,
    referentiel: referentiel as Referentiel,
    seuil: {
      concMax: nombreOuNull(c[S.CONC_MAX]),
      concMin: nombreOuNull(c[S.CONC_MIN]),
      fluxMax: nombreOuNull(c[S.FLUX_MAX_GJ]),
      unite: texte(c[S.UNITE]),
      source: texte(c[S.SOURCE]),
      statut: texte(c[S.STATUT]),
    },
  };
}

export type EvenementJournal = {
  id: string;
  date: string;
  titre: string;
  type: string;
  description: string;
  incidence: string;
  statut: string;
  source: string;
  commentaire: string;
};

export function versEvenement(id: string, c: Champs): EvenementJournal | null {
  const date = texte(c[J.DATE]);
  const titre = texte(c[J.TITRE]);
  if (!date || !titre) return null;
  return {
    id,
    date,
    titre,
    type: texte(c[J.TYPE]),
    description: texte(c[J.DESCRIPTION]),
    incidence: texte(c[J.INCIDENCE]),
    statut: texte(c[J.STATUT]),
    source: texte(c[J.SOURCE]),
    commentaire: texte(c[J.COMMENTAIRE]),
  };
}

/**
 * Débit de calcul des VLE en flux de la proposition Antea vA (décision de C. Lacome du 10/12/2026) :
 * Antea a calculé ses flux sur 32,7 m³/h ; l'application retient 32 m³/h par prudence (VLE flux plus basses).
 */
export const DEBIT_CALCUL_ANTEA_M3H = 32;

/**
 * VLE en flux de la proposition Antea vA, absentes de la table des seuils : concentration maximale (mg/L = g/m³)
 * × débit de calcul × 24 h, en g/j. Seulement pour les seuils exprimés en mg/L, sans plage (le pH est exclu),
 * et jamais pour les référentiels de l'AP, dont les VLE en flux sont reprises sans recalcul.
 */
export function completerFluxAntea(seuils: SeuilEnregistre[], debitM3h: number = DEBIT_CALCUL_ANTEA_M3H): SeuilEnregistre[] {
  return seuils.map((s) => {
    const { concMax, concMin, fluxMax, unite } = s.seuil;
    const enMgL = unite.trim() === "" || unite.trim().toLowerCase() === "mg/l";
    if (s.referentiel !== "Proposition Antea vA" || fluxMax !== null || concMax === null || concMin !== null || !enMgL) return s;
    return {
      ...s,
      seuil: {
        ...s.seuil,
        fluxMax: concMax * debitM3h * 24,
        source: `${s.seuil.source ? `${s.seuil.source} ; ` : ""}VLE flux calculée : concentration × ${debitM3h} m³/h × 24 h`,
      },
    };
  });
}
