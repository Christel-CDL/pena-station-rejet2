import "server-only";
import { listRecords, createRecord, createRecords, updateRecord, televerserPieceJointe } from "./client";
import { LIGNES_FIELDS as L, SITUATIONS_FIELDS as S, TABLES_CONTRAT } from "./constants";
import {
  A_EXAMINER,
  nomSituation,
  versEngagement,
  versJalon,
  versLigne,
  versPoste,
  versSituation,
  type Avis,
  type Decision,
  type DepotSituation,
  type Engagement,
  type Jalon,
  type LigneDepot,
  type LigneSituation,
  type Poste,
  type Situation,
} from "@/lib/contrat";

export type DonneesContrat = { postes: Poste[]; situations: Situation[]; jalons: Jalon[]; engagements: Engagement[]; lignes: LigneSituation[] };

function convertir<T>(rs: { id: string; fields: Record<string, unknown> }[], f: (id: string, c: Record<string, unknown>) => T | null): T[] {
  return rs.map((r) => f(r.id, r.fields)).filter((x): x is T => x !== null);
}

/** Lecture des tables du contrat. Droits vérifiés par l'appelant (accesContrat). */
export async function lireContrat(): Promise<DonneesContrat> {
  const [p, s, j, e, l] = await Promise.all([
    listRecords(TABLES_CONTRAT.POSTES),
    listRecords(TABLES_CONTRAT.SITUATIONS),
    listRecords(TABLES_CONTRAT.PLANNING),
    listRecords(TABLES_CONTRAT.ENGAGEMENTS),
    listRecords(TABLES_CONTRAT.LIGNES),
  ]);
  return {
    postes: convertir(p, versPoste),
    situations: convertir(s, versSituation),
    jalons: convertir(j, versJalon),
    engagements: convertir(e, versEngagement),
    lignes: convertir(l, versLigne),
  };
}

/** Lignes de la situation saisies par SOLREM au dépôt (décision du 17/12/2026). */
export async function creerLignes(situationId: string, dateSituation: string, lignes: LigneDepot[]): Promise<void> {
  if (lignes.length === 0) return;
  await createRecords(
    TABLES_CONTRAT.LIGNES,
    lignes.map((x) => ({
      [L.LIGNE]: `${dateSituation.slice(0, 7)} / ${x.poste} ${x.libelle}`.slice(0, 200),
      [L.SITUATION]: [situationId],
      [L.POSTE]: [x.posteId],
      [L.MONTANT_HT]: x.montantHT,
      ...(x.avancement !== null ? { [L.AVANCEMENT]: x.avancement } : {}),
      ...(x.quantite !== null ? { [L.QUANTITE]: x.quantite } : {}),
    })),
  );
}

/** Situation déposée par SOLREM : « À examiner », signée, PDF joint ensuite. */
export async function creerSituation(
  d: DepotSituation,
  pdf: { nom: string; contenu: Uint8Array },
  utilisateurId: string,
  aujourdhui: string,
  historique: string,
): Promise<{ id: string; pdfJoint: boolean }> {
  const r = await createRecord(TABLES_CONTRAT.SITUATIONS, {
    [S.NOM]: nomSituation(d.numero, d.date),
    [S.DATE]: d.date,
    [S.MONTANT_HT]: d.montantHT,
    [S.BON_A_PAYER]: A_EXAMINER,
    [S.SOURCE]: `Déposée dans l'application le ${aujourdhui}${d.observations ? ` : ${d.observations}` : ""}`,
    [S.DEPOSEE_PAR]: [utilisateurId],
    [S.DEPOSEE_LE]: aujourdhui,
    [S.HISTORIQUE]: historique,
  });
  let pdfJoint = true;
  try {
    await televerserPieceJointe(r.id, S.PDF, pdf.nom, "application/pdf", pdf.contenu);
  } catch (err) {
    pdfJoint = false;
    console.error("[contrat] PDF non joint :", err instanceof Error ? err.message : "erreur inconnue");
  }
  return { id: r.id, pdfJoint };
}

export async function enregistrerAvis(id: string, avis: Avis, commentaire: string, aujourdhui: string, historique: string): Promise<void> {
  await updateRecord(TABLES_CONTRAT.SITUATIONS, id, {
    [S.AVIS_CDL]: avis,
    [S.OBSERVATIONS_CDL]: commentaire.trim(),
    [S.AVIS_LE]: aujourdhui,
    [S.HISTORIQUE]: historique,
  });
}

export async function ajouterHistoriqueSituation(id: string, historique: string): Promise<void> {
  await updateRecord(TABLES_CONTRAT.SITUATIONS, id, { [S.HISTORIQUE]: historique });
}

export async function enregistrerDecision(id: string, decision: Decision, motif: string, utilisateurId: string, aujourdhui: string, historique: string): Promise<void> {
  await updateRecord(TABLES_CONTRAT.SITUATIONS, id, {
    [S.BON_A_PAYER]: decision,
    [S.MOTIF_DECISION]: motif.trim(),
    [S.DECIDE_PAR]: [utilisateurId],
    [S.DECISION_LE]: aujourdhui,
    [S.HISTORIQUE]: historique,
  });
}
