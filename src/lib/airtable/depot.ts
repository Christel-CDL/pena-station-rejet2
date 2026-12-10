import "server-only";
import { createRecord, createRecords, televerserPieceJointe } from "./client";
import { PRELEVEMENTS_FIELDS as P, RESULTATS_FIELDS as R, TABLES_MESURE } from "./constants";
import type { EnteteDepot, ValeurLue } from "@/lib/depot-rapport";
import { nomPrelevement, nomResultat } from "@/lib/depot-rapport";
import { POINTS_SORTIE } from "@/lib/vue-ensemble";

export type LigneDepot = { parametreId: string; symbole: string; lue: ValeurLue };

/**
 * Enregistre un dépôt : prélèvement « à valider » (Validé CDL décoché), ses résultats, puis le PDF.
 * Droits et doublons vérifiés par l'appelant. Renvoie l'identifiant du prélèvement.
 */
export async function enregistrerDepot(
  e: EnteteDepot & { volume24h: number | null; debitM3h: number | null; observations: string },
  lignes: LigneDepot[],
  pdf: { nom: string; contenu: Uint8Array },
  utilisateurId: string,
  aujourdhui: string,
): Promise<{ id: string; pdfJoint: boolean }> {
  const prelevement = await createRecord(TABLES_MESURE.PRELEVEMENTS, {
    [P.NOM]: nomPrelevement(e, e.debitM3h),
    [P.DATE]: e.date,
    [P.REJET]: "Rejet 2",
    [P.POINT]: e.point,
    // Eaux traitées analysées : rejetées au milieu par défaut ; la recirculation n'est retenue que si SOLREM l'indique (09/12/2026).
    ...(POINTS_SORTIE.includes(e.point) ? { [P.DEVENIR]: "Rejeté au milieu" } : {}),
    [P.TYPE]: e.type,
    [P.CADRE]: e.cadre,
    [P.LABORATOIRE]: e.laboratoire.trim(),
    [P.NUMERO_RAPPORT]: e.numeroRapport.trim(),
    ...(e.volume24h !== null ? { [P.VOLUME_24H]: e.volume24h } : {}),
    ...(e.debitM3h !== null ? { [P.DEBIT_TRAITEMENT]: e.debitM3h } : {}),
    ...(e.observations.trim() ? { [P.OBSERVATIONS]: e.observations.trim() } : {}),
    [P.SOURCE]: `Rapport déposé dans l'application le ${aujourdhui}`,
    [P.VALIDE_CDL]: false,
    [P.DEPOSE_PAR]: [utilisateurId],
    [P.DEPOSE_LE]: aujourdhui,
  });
  await createRecords(
    TABLES_MESURE.RESULTATS,
    lignes.map((l) => ({
      [R.NOM]: nomResultat(l.symbole, e),
      [R.PRELEVEMENT]: [prelevement.id],
      [R.PARAMETRE]: [l.parametreId],
      [R.VALEUR_RAPPORTEE]: l.lue.rapportee,
      ...(l.lue.inferieurLQ ? { [R.INFERIEUR_LQ]: true, [R.LQ]: l.lue.lq } : { [R.VALEUR]: l.lue.valeur }),
    })),
  );
  let pdfJoint = true;
  try {
    await televerserPieceJointe(prelevement.id, P.RAPPORT_PDF, pdf.nom, "application/pdf", pdf.contenu);
  } catch (err) {
    pdfJoint = false;
    console.error("[depot] PDF non joint :", err instanceof Error ? err.message : "erreur inconnue");
  }
  return { id: prelevement.id, pdfJoint };
}
