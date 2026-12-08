import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import { PASSAGES_FIELDS as P, RELEVES_FIELDS as R, TABLE_PASSAGES, TABLES_MESURE } from "./constants";
import type { Utilisateur } from "./utilisateurs-regles";
import { versReleve, type Releve } from "./releves-regles";
import { libellePassage } from "@/lib/passages-regles";
import { creneauDepuisHeure, libelleReleve, organismeDepuis, type CleMesure, type Saisie } from "@/lib/saisie-regles";

const CHAMP_MESURE: Record<CleMesure, string> = {
  phEntree: R.PH_ENTREE,
  phSortie: R.PH_SORTIE,
  tempEntree: R.TEMP_ENTREE,
  tempSortie: R.TEMP_SORTIE,
  condEntree: R.COND_ENTREE,
  condSortie: R.COND_SORTIE,
  turbEntree: R.TURB_ENTREE,
  turbSortie: R.TURB_SORTIE,
  index: R.INDEX_COMPTEUR,
  debit: R.DEBIT,
  hauteur: R.HAUTEUR_BASSIN,
};

/** Tous les relevés d'exploitation (écran Résultats, source « in situ »). */
export async function lireReleves(): Promise<Releve[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  return enregistrements.map((e) => versReleve(e.id, e.fields)).filter((r): r is Releve => r !== null);
}

/** Dates et index compteur des relevés, pour le contrôle « index croissant ». */
export async function lireIndexReleves(): Promise<{ date: string; index: number | null }[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  return enregistrements
    .map((e) => ({
      date: typeof e.fields[R.DATE] === "string" ? (e.fields[R.DATE] as string) : "",
      index: typeof e.fields[R.INDEX_COMPTEUR] === "number" ? (e.fields[R.INDEX_COMPTEUR] as number) : null,
    }))
    .filter((r) => r.date !== "");
}

/**
 * Enregistre la saisie terrain, signée (auteur, compte, organisme) et horodatée par Airtable,
 * puis confirme le passage : passage prévu → « Réalisé » ; sinon création d'un passage imprévu réalisé.
 * Le relevé n'est jamais marqué « Validé CDL » ici : la validation reste à l'administratrice.
 * Renvoie false si le relevé est enregistré mais que la mise à jour du passage a échoué.
 */
export async function enregistrerSaisie(s: Saisie, auteur: Utilisateur): Promise<{ passageMisAJour: boolean }> {
  const organisme = organismeDepuis(auteur.organisation);
  const champs: Record<string, unknown> = {
    [R.NOM]: libelleReleve(s.date, s.heure),
    [R.DATE]: s.date,
    [R.HEURE]: s.heure,
    [R.ETAT_REJET]: s.etat,
    [R.AUTEUR]: auteur.nom || "Compte sans nom",
    [R.SAISI_PAR]: [auteur.id],
    [R.ORIGINE]: "Formulaire",
    ...(organisme ? { [R.ORGANISME]: organisme } : {}),
    ...(s.echantillons ? { [R.ECHANTILLONS]: true } : {}),
    ...(s.refEchantillons ? { [R.REF_ECHANTILLONS]: s.refEchantillons } : {}),
    ...(s.observations ? { [R.OBSERVATIONS]: s.observations } : {}),
  };
  for (const [cle, valeur] of Object.entries(s.mesures) as [CleMesure, number][]) champs[CHAMP_MESURE[cle]] = valeur;

  const releve = await createRecord(TABLES_MESURE.RELEVES, champs);

  try {
    if (s.passageId) {
      await updateRecord(TABLE_PASSAGES, s.passageId, { [P.STATUT]: "Réalisé", [P.RELEVE]: [releve.id] });
    } else {
      const creneau = creneauDepuisHeure(s.heure);
      const motif = s.motifImprevu ?? "Point sur site";
      await createRecord(TABLE_PASSAGES, {
        [P.LIBELLE]: libellePassage({ date: s.date, creneau, motif }),
        [P.DATE]: s.date,
        [P.CRENEAU]: creneau,
        [P.MOTIF]: motif,
        [P.INTERVENANT]: [auteur.id],
        [P.STATUT]: "Réalisé",
        [P.IMPREVU]: true,
        [P.RELEVE]: [releve.id],
      });
    }
    return { passageMisAJour: true };
  } catch (e) {
    console.error("[saisie] relevé enregistré, passage non mis à jour :", e instanceof Error ? e.message : "erreur inconnue");
    return { passageMisAJour: false };
  }
}
