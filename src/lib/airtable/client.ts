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

async function ecrire(methode: "POST" | "PATCH", chemin: string, corps: unknown): Promise<AirtableRecord> {
  const pat = process.env.AIRTABLE_PAT;
  if (!pat) throw new Error("AIRTABLE_PAT manquant (variable d'environnement serveur).");
  // En écriture, returnFieldsByFieldId se passe dans le corps de la requête.
  const reponse = await fetch(`${API}/${BASE_ID}/${chemin}`, {
    method: methode,
    headers: { Authorization: `Bearer ${pat}`, "Content-Type": "application/json" },
    // Champs adressés par ID ; pas de typecast : une valeur hors liste doit échouer, pas créer une option.
    body: JSON.stringify({ ...(corps as object), returnFieldsByFieldId: true }),
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`Airtable ${chemin.split("/")[0]} : écriture HTTP ${reponse.status}`);
  return (await reponse.json()) as AirtableRecord;
}

/** Crée un enregistrement. Les droits sont vérifiés par l'appelant (Server Action). */
export function createRecord(tableId: string, fields: Record<string, unknown>): Promise<AirtableRecord> {
  return ecrire("POST", tableId, { fields });
}

/** Modifie les seuls champs fournis d'un enregistrement. */
export function updateRecord(tableId: string, recordId: string, fields: Record<string, unknown>): Promise<AirtableRecord> {
  return ecrire("PATCH", `${tableId}/${recordId}`, { fields });
}

/** Crée plusieurs enregistrements, par lots de 10 (limite de l'API). Droits vérifiés par l'appelant. */
export async function createRecords(tableId: string, liste: Record<string, unknown>[]): Promise<AirtableRecord[]> {
  const crees: AirtableRecord[] = [];
  for (let i = 0; i < liste.length; i += 10) {
    const lot = liste.slice(i, i + 10).map((fields) => ({ fields }));
    const r = (await ecrire("POST", tableId, { records: lot })) as unknown as { records: AirtableRecord[] };
    crees.push(...r.records);
  }
  return crees;
}

/**
 * Téléverse un fichier (5 Mo au plus) dans un champ pièce jointe d'un enregistrement existant
 * (API « uploadAttachment » d'Airtable, contenu en base64). Droits vérifiés par l'appelant.
 */
export async function televerserPieceJointe(recordId: string, champId: string, nom: string, typeMime: string, contenu: Uint8Array): Promise<void> {
  const pat = process.env.AIRTABLE_PAT;
  if (!pat) throw new Error("AIRTABLE_PAT manquant (variable d'environnement serveur).");
  const reponse = await fetch(`https://content.airtable.com/v0/${BASE_ID}/${recordId}/${champId}/uploadAttachment`, {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}`, "Content-Type": "application/json" },
    body: JSON.stringify({ contentType: typeMime, filename: nom, file: Buffer.from(contenu).toString("base64") }),
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`Airtable pièce jointe : HTTP ${reponse.status}`);
}
