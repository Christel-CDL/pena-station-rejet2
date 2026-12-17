// Conversion d'un enregistrement RELEVÉS D'EXPLOITATION. Module pur, testable : un champ vide reste null.
import { RELEVES_FIELDS as R } from "./constants";
import { ETATS_VOYANT, type EtatVoyant } from "@/lib/saisie-regles";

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
  pluie: number | null; // pluviomètre manuel du site (mm), saisi au passage
  voyantBoues: EtatVoyant | null; // coffret d'alarme du décanteur lamellaire ; null = non relevé
  voyantHc: EtatVoyant | null;
  index: number | null;
  volumeJour: number | null;
  auteur: string;
  observations: string;
  compteRendu: string; // compte rendu du passage (obligatoire en saisie depuis le 17/12/2026 ; vide avant)
  valide: boolean; // case « Validé CDL »
  retenu: boolean; // affiché et utilisé dans les calculs : voir estRetenu
};

/** Relevé supprimé par l'administratrice : conservé dans Airtable, ignoré par l'app (écrans et calculs). */
export function estSupprime(c: Record<string, unknown>): boolean {
  return typeof c[R.SUPPRIME_LE] === "string" && c[R.SUPPRIME_LE] !== "";
}

/** Origine d'un relevé saisi dans l'application par son auteur (formulaire de saisie terrain). */
export const ORIGINE_FORMULAIRE = "Formulaire";

/**
 * Relevé retenu (affiché, utilisé pour le niveau du bassin, le compteur et le flux) :
 * - saisi dans l'application (origine « Formulaire ») : retenu dès la saisie, l'intervenant est responsable
 *   de son relevé ; une erreur se traite par une correction de l'administratrice (décision du 16/12/2026) ;
 * - saisi directement dans Airtable (autre origine) : retenu seulement une fois « Validé CDL ».
 */
export function estRetenu(c: Record<string, unknown>): boolean {
  if (c[R.VALIDE_CDL] === true) return true;
  const o = c[R.ORIGINE];
  const origine = typeof o === "string" ? o : o && typeof o === "object" && "name" in o ? String((o as { name: unknown }).name) : "";
  return origine === ORIGINE_FORMULAIRE;
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const t = (v: unknown) => (typeof v === "string" ? v : "");
/** Liste déroulante Airtable (texte, ou objet { name } selon l'API) → Vert, Rouge ou null. */
function voyant(v: unknown): EtatVoyant | null {
  const x = typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "";
  return (ETATS_VOYANT as readonly string[]).includes(x) ? (x as EtatVoyant) : null;
}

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
    pluie: n(c[R.PLUIE]),
    voyantBoues: voyant(c[R.VOYANT_BOUES]),
    voyantHc: voyant(c[R.VOYANT_HC]),
    index: n(c[R.INDEX_COMPTEUR]),
    volumeJour: n(c[R.VOLUME_JOUR]),
    auteur: t(c[R.AUTEUR]),
    observations: t(c[R.OBSERVATIONS]),
    compteRendu: t(c[R.COMPTE_RENDU]),
    valide: c[R.VALIDE_CDL] === true,
    retenu: estRetenu(c),
  };
}
