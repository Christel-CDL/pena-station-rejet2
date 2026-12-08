import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import { COMMENTAIRES_FIELDS as F, TABLE_COMMENTAIRES } from "./constants";
import { versCommentaire, type Commentaire, type NouveauCommentaire, type StatutCommentaire } from "@/lib/commentaires";

export async function lireCommentaires(): Promise<Commentaire[]> {
  return (await listRecords(TABLE_COMMENTAIRES)).map((e) => versCommentaire(e.id, e.fields)).filter((c): c is Commentaire => c !== null);
}

/** Création, toujours « À valider ». Les droits sont vérifiés par l'appelant (Server Action). */
export async function creerCommentaire(c: NouveauCommentaire, saisiParId: string): Promise<void> {
  await createRecord(TABLE_COMMENTAIRES, {
    ...(c.titre ? { [F.TITRE]: c.titre } : {}),
    [F.ECRAN]: c.ecran,
    [F.TEXTE]: c.texte,
    [F.REDIGE_PAR]: c.redigePar,
    [F.DATE]: c.date,
    [F.STATUT]: "À valider",
    [F.DIFFUSION]: c.diffusion,
    [F.SAISI_PAR]: [saisiParId],
  });
}

/** Changement de statut ; « Validé le » est renseigné à la validation et effacé sinon. */
export async function changerStatut(id: string, statut: StatutCommentaire, aujourdhui: string): Promise<void> {
  await updateRecord(TABLE_COMMENTAIRES, id, { [F.STATUT]: statut, [F.VALIDE_LE]: statut === "Validé" ? aujourdhui : null });
}
