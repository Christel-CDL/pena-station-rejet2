// Conversion d'un enregistrement RELEVÉS D'EXPLOITATION. Module pur, testable : un champ vide reste null.
import { RELEVES_FIELDS as R } from "./constants";

export type Releve = {
  id: string;
  date: string;
  heure: string;
  etat: string;
  phEntree: number | null;
  phSortie: number | null;
  tempEntree: number | null;
  tempSortie: number | null;
  condEntree: number | null;
  condSortie: number | null;
  turbEntree: number | null;
  turbSortie: number | null;
  debit: number | null;
  hauteur: number | null;
  bouesDecanteur: number | null;
  hcSeparateur: number | null;
  index: number | null;
  volumeJour: number | null;
  auteur: string;
  observations: string;
  valide: boolean;
};

/** Relevé supprimé par l'administratrice : conservé dans Airtable, ignoré par l'app (écrans et calculs). */
export function estSupprime(c: Record<string, unknown>): boolean {
  return typeof c[R.SUPPRIME_LE] === "string" && c[R.SUPPRIME_LE] !== "";
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const t = (v: unknown) => (typeof v === "string" ? v : "");

export function versReleve(id: string, c: Record<string, unknown>): Releve | null {
  const date = t(c[R.DATE]);
  if (!date || estSupprime(c)) return null;
  return {
    id,
    date,
    heure: t(c[R.HEURE]),
    etat: t(c[R.ETAT_REJET]),
    phEntree: n(c[R.PH_ENTREE]),
    phSortie: n(c[R.PH_SORTIE]),
    tempEntree: n(c[R.TEMP_ENTREE]),
    tempSortie: n(c[R.TEMP_SORTIE]),
    condEntree: n(c[R.COND_ENTREE]),
    condSortie: n(c[R.COND_SORTIE]),
    turbEntree: n(c[R.TURB_ENTREE]),
    turbSortie: n(c[R.TURB_SORTIE]),
    debit: n(c[R.DEBIT]),
    hauteur: n(c[R.HAUTEUR_BASSIN]),
    bouesDecanteur: n(c[R.BOUES_DECANTEUR]),
    hcSeparateur: n(c[R.HC_SEPARATEUR]),
    index: n(c[R.INDEX_COMPTEUR]),
    volumeJour: n(c[R.VOLUME_JOUR]),
    auteur: t(c[R.AUTEUR]),
    observations: t(c[R.OBSERVATIONS]),
    valide: c[R.VALIDE_CDL] === true,
  };
}
