import "server-only";
import { createRecord, listRecords, televerserPieceJointe } from "./client";
import { MAINTENANCES_FIELDS as M, TABLE_EQUIPEMENTS, TABLE_MAINTENANCES } from "./constants";
import { libelleIntervention, versIntervention, versOrgane, type Intervention, type NouvelleIntervention, type Organe } from "@/lib/maintenance";

/** Organes et ouvrages de ÉQUIPEMENTS (les lignes du contrat sont écartées). */
export async function lireOrganes(): Promise<Organe[]> {
  return (await listRecords(TABLE_EQUIPEMENTS)).map((e) => versOrgane(e.id, e.fields)).filter((x): x is Organe => x !== null);
}

/** Interventions du carnet, sans les lignes supprimées. */
export async function lireInterventions(): Promise<Intervention[]> {
  return (await listRecords(TABLE_MAINTENANCES)).map((e) => versIntervention(e.id, e.fields)).filter((x): x is Intervention => x !== null);
}

/** Crée une intervention signée par le compte. Les droits sont vérifiés par l'appelant (Server Action). */
export async function creerIntervention(v: NouvelleIntervention, saisiParId: string): Promise<string> {
  const r = await createRecord(TABLE_MAINTENANCES, {
    [M.LIBELLE]: libelleIntervention(v.date, v.equipement, v.nature),
    [M.DATE]: v.date,
    [M.HEURE]: v.heure || undefined,
    [M.EQUIPEMENT]: [v.equipement.id],
    [M.NATURE]: v.nature,
    [M.RESULTAT]: v.resultat,
    [M.VALEURS]: v.valeurs || undefined,
    [M.OBSERVATIONS]: v.observations || undefined,
    [M.ORGANISME]: v.organisme,
    [M.OPERATEUR]: v.operateur,
    [M.SAISI_PAR]: saisiParId ? [saisiParId] : undefined,
    [M.ORIGINE]: "Application",
  });
  return r.id;
}

/** Joint un fichier (déjà contrôlé) à une intervention. */
export function joindrePiece(interventionId: string, nom: string, typeMime: string, contenu: Uint8Array): Promise<void> {
  return televerserPieceJointe(interventionId, M.PIECES, nom, typeMime, contenu);
}
