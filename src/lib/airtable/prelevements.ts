import "server-only";
import { updateRecord } from "./client";
import { PRELEVEMENTS_FIELDS as P, TABLES_MESURE } from "./constants";
import type { Devenir } from "./mesures-regles";

/** Met à jour le seul champ « Devenir des eaux traitées » d'un prélèvement. Droits vérifiés par l'appelant. */
export async function changerDevenirPrelevement(id: string, devenir: Exclude<Devenir, "">): Promise<void> {
  await updateRecord(TABLES_MESURE.PRELEVEMENTS, id, { [P.DEVENIR]: devenir });
}

/** Validation CDL d'un prélèvement : case « Validé CDL », date et compte. Droits vérifiés par l'appelant. */
export async function validerPrelevement(id: string, aujourdhui: string, utilisateurId: string): Promise<void> {
  await updateRecord(TABLES_MESURE.PRELEVEMENTS, id, { [P.VALIDE_CDL]: true, [P.VALIDE_LE]: aujourdhui, [P.VALIDE_PAR]: [utilisateurId] });
}
