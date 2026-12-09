import "server-only";
import { listRecords, updateRecord } from "./client";
import { PARAMETRES_BASSIN_FIELDS as F, TABLE_PARAMETRES_BASSIN } from "./constants";
import { historiqueBassinComplete, versParametre, type ModificationBassin, type ParametreBassin } from "@/lib/parametres-bassin";

export async function lireParametresBassin(): Promise<ParametreBassin[]> {
  return (await listRecords(TABLE_PARAMETRES_BASSIN)).map((e) => versParametre(e.id, e.fields)).filter((p): p is ParametreBassin => p !== null);
}

/** Valeur, source, date, auteur (lien UTILISATEURS) et ligne ajoutée à l'historique. */
export async function modifierParametreBassin(avant: ParametreBassin, m: ModificationBassin, ligne: string, aujourdhui: string, utilisateurId: string): Promise<void> {
  await updateRecord(TABLE_PARAMETRES_BASSIN, avant.id, {
    [F.VALEUR]: m.valeur,
    [F.SOURCE]: m.source,
    [F.MODIFIE_LE]: aujourdhui,
    [F.MODIFIE_PAR]: [utilisateurId],
    [F.HISTORIQUE]: historiqueBassinComplete(avant.historique, ligne),
  });
}
