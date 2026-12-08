import "server-only";
import { listRecords } from "./client";
import { TABLES_MESURE } from "./constants";
import {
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

function convertir<T>(enregistrements: { id: string; fields: Record<string, unknown> }[], f: (id: string, c: Record<string, unknown>) => T | null): T[] {
  return enregistrements.map((e) => f(e.id, e.fields)).filter((x): x is T => x !== null);
}

export type DonneesMesures = {
  prelevements: Prelevement[];
  resultats: Resultat[];
  parametres: Parametre[];
  seuils: SeuilEnregistre[];
  journal: EvenementJournal[];
};

/** Lecture des tables de mesure, en parallèle. Aucune mise en cache (voir client.ts). */
export async function lireMesures(): Promise<DonneesMesures> {
  const [p, r, pa, s, j] = await Promise.all([
    listRecords(TABLES_MESURE.PRELEVEMENTS),
    listRecords(TABLES_MESURE.RESULTATS),
    listRecords(TABLES_MESURE.PARAMETRES),
    listRecords(TABLES_MESURE.SEUILS),
    listRecords(TABLES_MESURE.JOURNAL),
  ]);
  return {
    prelevements: convertir(p, versPrelevement),
    resultats: convertir(r, versResultat),
    parametres: convertir(pa, versParametre),
    seuils: convertir(s, (_id, c) => versSeuil(c)),
    journal: convertir(j, versEvenement),
  };
}
