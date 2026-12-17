import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import { PASSAGES_FIELDS as P, RELEVES_FIELDS as R, TABLE_PASSAGES, TABLES_MESURE } from "./constants";
import type { Utilisateur } from "./utilisateurs-regles";
import { ORIGINE_FORMULAIRE, estSupprime, versReleve, type Releve } from "./releves-regles";
import { libellePassage } from "@/lib/passages-regles";
import { historiqueComplete, versReleveCorrigeable, type Correction, type ReleveCorrigeable } from "@/lib/correction-saisie";
import { creneauDepuisHeure, libelleReleve, organismeDepuis, texteCompteRendu, type CleMesure, type RepereReleve, type Saisie } from "@/lib/saisie-regles";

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
  pluie: R.PLUIE,
};

/** Tous les relevés d'exploitation (écran Résultats, source « in situ »). */
export async function lireReleves(): Promise<Releve[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  return enregistrements.map((e) => versReleve(e.id, e.fields)).filter((r): r is Releve => r !== null);
}

/** Dates, heures, index compteur et état du rejet des relevés (index croissant, début de recirculation). */
export async function lireIndexReleves(): Promise<RepereReleve[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  const texte = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");
  return enregistrements
    .filter((e) => !estSupprime(e.fields))
    .map((e) => ({
      date: typeof e.fields[R.DATE] === "string" ? (e.fields[R.DATE] as string) : "",
      heure: texte(e.fields[R.HEURE]),
      index: typeof e.fields[R.INDEX_COMPTEUR] === "number" ? (e.fields[R.INDEX_COMPTEUR] as number) : null,
      etat: texte(e.fields[R.ETAT_REJET]),
    }))
    .filter((r) => r.date !== "");
}

/**
 * Enregistre la saisie terrain, signée (auteur, compte, organisme) et horodatée par Airtable,
 * puis confirme le passage : passage prévu → « Réalisé » ; sinon création d'un passage imprévu réalisé.
 * Le relevé n'est jamais marqué « Validé CDL » ici : la validation reste à l'administratrice.
 * Renvoie false si le relevé est enregistré mais que la mise à jour du passage a échoué.
 */
export async function enregistrerSaisie(s: Saisie, saisisseur: Utilisateur, intervenant: Utilisateur | null = null): Promise<{ passageMisAJour: boolean }> {
  // Saisie pour le compte d'autrui (pilotage, fiche papier) : l'auteur des mesures est l'intervenant,
  // le compte qui saisit reste tracé dans « Saisi par » et dans le libellé de l'auteur.
  const auteur = intervenant ?? saisisseur;
  const organisme = organismeDepuis(auteur.organisation);
  const nomAuteur = auteur.nom || "Compte sans nom";
  const champs: Record<string, unknown> = {
    [R.NOM]: libelleReleve(s.date, s.heure),
    [R.DATE]: s.date,
    [R.HEURE]: s.heure,
    [R.ETAT_REJET]: s.etat,
    [R.AUTEUR]: intervenant ? `${nomAuteur} (fiche de terrain saisie par ${saisisseur.nom || "un compte sans nom"})` : nomAuteur,
    [R.SAISI_PAR]: [saisisseur.id],
    [R.ORIGINE]: ORIGINE_FORMULAIRE,
    ...(organisme ? { [R.ORGANISME]: organisme } : {}),
    ...(s.echantillons ? { [R.ECHANTILLONS]: true } : {}),
    ...(s.refEchantillons ? { [R.REF_ECHANTILLONS]: s.refEchantillons } : {}),
    ...(s.observations ? { [R.OBSERVATIONS]: s.observations } : {}),
    [R.COMPTE_RENDU]: texteCompteRendu(s.actions, s.compteRendu),
  };
  for (const [cle, valeur] of Object.entries(s.mesures) as [CleMesure, number][]) champs[CHAMP_MESURE[cle]] = valeur;
  // Voyant non relevé : champ laissé vide (jamais supposé vert).
  if (s.voyants.voyantBoues) champs[R.VOYANT_BOUES] = s.voyants.voyantBoues;
  if (s.voyants.voyantHc) champs[R.VOYANT_HC] = s.voyants.voyantHc;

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

/** Relevés avec les champs utiles à la correction (organisme, origine, échantillons, historique). */
export async function lireRelevesCorrigeables(): Promise<ReleveCorrigeable[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  return enregistrements.map((e) => versReleveCorrigeable(e.id, e.fields)).filter((r): r is ReleveCorrigeable => r !== null);
}

/**
 * Applique la correction de l'administratrice : valeurs corrigées, libellé recalculé si la date ou l'heure change,
 * ligne ajoutée à l'historique (jamais réécrit), date de correction. L'auteur et le compte qui a saisi restent inchangés.
 */
export async function appliquerCorrection(avant: ReleveCorrigeable, c: Correction, ligne: string, aujourdhui: string): Promise<void> {
  const date = typeof c.champs[R.DATE] === "string" ? (c.champs[R.DATE] as string) : avant.date;
  const heure = typeof c.champs[R.HEURE] === "string" ? (c.champs[R.HEURE] as string) : avant.heure;
  await updateRecord(TABLES_MESURE.RELEVES, avant.id, {
    ...c.champs,
    ...(date !== avant.date || heure !== avant.heure ? { [R.NOM]: libelleReleve(date, heure) } : {}),
    [R.HISTORIQUE_CORRECTIONS]: historiqueComplete(avant.historique, ligne),
    [R.CORRIGE_LE]: aujourdhui,
  });
}

/**
 * Suppression d'un relevé par l'administratrice : le relevé n'est pas effacé d'Airtable (traçabilité),
 * il est daté « Supprimé le » et l'app l'ignore ensuite partout. Motif ajouté à l'historique, jamais réécrit.
 */
export async function marquerSupprime(avant: ReleveCorrigeable, ligne: string, aujourdhui: string): Promise<void> {
  await updateRecord(TABLES_MESURE.RELEVES, avant.id, {
    [R.HISTORIQUE_CORRECTIONS]: historiqueComplete(avant.historique, ligne),
    [R.SUPPRIME_LE]: aujourdhui,
  });
}

export type ReleveSupprime = { id: string; date: string; heure: string; auteur: string; supprimeLe: string; motif: string };

/** Relevés supprimés, pour la liste de contrôle de l'onglet Corrections. */
export async function lireRelevesSupprimes(): Promise<ReleveSupprime[]> {
  const enregistrements = await listRecords(TABLES_MESURE.RELEVES);
  const t = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");
  return enregistrements
    .filter((e) => estSupprime(e.fields))
    .map((e) => {
      const lignes = t(e.fields[R.HISTORIQUE_CORRECTIONS]).split("\n").filter((l) => l.includes("suppression par"));
      const derniere = lignes[lignes.length - 1] ?? "";
      return {
        id: e.id,
        date: t(e.fields[R.DATE]),
        heure: t(e.fields[R.HEURE]),
        auteur: t(e.fields[R.AUTEUR]),
        supprimeLe: t(e.fields[R.SUPPRIME_LE]),
        motif: derniere.includes("Motif : ") ? derniere.slice(derniere.indexOf("Motif : ") + 8) : "",
      };
    });
}
