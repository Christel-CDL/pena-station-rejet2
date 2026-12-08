import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import { PASSAGES_FIELDS as F, TABLE_PASSAGES } from "./constants";
import { libellePassage, versPassage, type Passage, type Planification } from "@/lib/passages-regles";

export async function lirePassages(): Promise<Passage[]> {
  const enregistrements = await listRecords(TABLE_PASSAGES);
  return enregistrements.map((e) => versPassage(e.id, e.fields)).filter((p): p is Passage => p !== null);
}

export async function creerPassage(p: Planification, planifieParId: string): Promise<void> {
  await createRecord(TABLE_PASSAGES, {
    [F.LIBELLE]: libellePassage(p),
    [F.DATE]: p.date,
    [F.CRENEAU]: p.creneau,
    [F.MOTIF]: p.motif,
    [F.INTERVENANT]: [p.intervenantId],
    [F.STATUT]: "Prévu",
    [F.PLANIFIE_PAR]: [planifieParId],
    ...(p.observations ? { [F.OBSERVATIONS]: p.observations } : {}),
  });
}

export async function marquerAnnule(id: string): Promise<void> {
  await updateRecord(TABLE_PASSAGES, id, { [F.STATUT]: "Annulé" });
}
