import "server-only";
import { BASE_ID } from "./constants";

const API = "https://api.airtable.com/v0";

export type AirtableRecord = { id: string; createdTime: string; fields: Record<string, unknown> };

/**
 * Lecture complète d'une table, paginée. Toujours avec returnFieldsByFieldId=true,
 * sinon Airtable indexe les champs par nom et les valeurs sont perdues.
 * Aucune mise en cache : une suspension dans Airtable doit couper l'accès tout de suite.
 */
export async function listRecords(tableId: string): Promise<AirtableRecord[]> {
  const pat = process.env.AIRTABLE_PAT;
  if (!pat) throw new Error("AIRTABLE_PAT manquant (variable d'environnement serveur).");

  const enregistrements: AirtableRecord[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(`${API}/${BASE_ID}/${tableId}`);
    url.searchParams.set("returnFieldsByFieldId", "true");
    url.searchParams.set("pageSize", "100");
    if (offset) url.searchParams.set("offset", offset);

    const reponse = await fetch(url, {
      headers: { Authorization: `Bearer ${pat}` },
      cache: "no-store",
    });
    if (!reponse.ok) {
      // Journal sans contenu de réponse (peut contenir des données) : seulement le code HTTP.
      throw new Error(`Airtable ${tableId} : HTTP ${reponse.status}`);
    }
    const corps = (await reponse.json()) as { records: AirtableRecord[]; offset?: string };
    enregistrements.push(...corps.records);
    offset = corps.offset;
  } while (offset);
  return enregistrements;
}
