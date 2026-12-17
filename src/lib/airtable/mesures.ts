import "server-only";
import { listRecords } from "./client";
import { TABLES_MESURE } from "./constants";
import {
  completerFluxAntea,
  versEvenement,
  versParametre,
  versPrelevement,
  versResultat,
  versSeuil,
  type EvenementJournal,
  type Parametre,
  type Prelevement,
  type Resultat,
  type SeuilEnregistre,
} from "./mesures-regles";
import { versReleve } from "./releves-regles";
import type { RepereCompteur } from "@/lib/volume-compteur";
import type { RepereEtatRejet } from "@/lib/vue-ensemble";

function convertir<T>(enregistrements: { id: string; fields: Record<string, unknown> }[], f: (id: string, c: Record<string, unknown>) => T | null): T[] {
  return enregistrements.map((e) => f(e.id, e.fields)).filter((x): x is T => x !== null);
}

export type DonneesMesures = {
  prelevements: Prelevement[];
  resultats: Resultat[];
  parametres: Parametre[];
  seuils: SeuilEnregistre[];
  journal: EvenementJournal[];
  // Index du compteur des relevés validés par CDL (volume du jour, décision du 10/12/2026). Absent : pas de compteur.
  compteur?: RepereCompteur[];
  // État du rejet des relevés de passage retenus (carte « État du rejet » de la Vue d'ensemble). Absent : aucun relevé.
  etatsReleves?: RepereEtatRejet[];
};

/** Prélèvements seuls (une table), pour la pastille de l'onglet Validation lue à chaque écran. */
export async function lirePrelevements(): Promise<Prelevement[]> {
  return convertir(await listRecords(TABLES_MESURE.PRELEVEMENTS), versPrelevement);
}

/** Lecture des tables de mesure, en parallèle. Aucune mise en cache (voir client.ts). */
export async function lireMesures(): Promise<DonneesMesures> {
  const [p, r, pa, s, j, re] = await Promise.all([
    listRecords(TABLES_MESURE.PRELEVEMENTS),
    listRecords(TABLES_MESURE.RESULTATS),
    listRecords(TABLES_MESURE.PARAMETRES),
    listRecords(TABLES_MESURE.SEUILS),
    listRecords(TABLES_MESURE.JOURNAL),
    listRecords(TABLES_MESURE.RELEVES),
  ]);
  const releves = convertir(re, versReleve).filter((x) => x.retenu);
  return {
    prelevements: convertir(p, versPrelevement),
    resultats: convertir(r, versResultat),
    parametres: convertir(pa, versParametre),
    seuils: completerFluxAntea(convertir(s, (_id, c) => versSeuil(c))),
    journal: convertir(j, versEvenement),
    // Relevés supprimés exclus par versReleve ; saisies directes Airtable non validées écartées (estRetenu).
    compteur: releves
      .filter((x) => x.index !== null)
      .map((x) => ({ date: x.date, heure: x.heure, index: x.index as number, debit: x.debit })),
    etatsReleves: releves.filter((x) => x.etat).map((x) => ({ date: x.date, heure: x.heure, etat: x.etat })),
  };
}
