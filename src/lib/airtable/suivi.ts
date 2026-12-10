import "server-only";
import type { NouvelEvenement } from "@/lib/exploitation";
import { SUIVI, entreeSuivi } from "@/lib/journal-auto";
import { SUIVI_JOURNAL, versEntreeSuivi, type EntreeSuivi } from "@/lib/suivi-reprise";

/**
 * Propose un événement à l'app de suivi PENA (file « Entrées à valider », jamais le journal directement).
 * Jeton distinct, côté serveur : SUIVI_AIRTABLE_PAT, limité à l'écriture dans cette table.
 * Sans jeton, rien n'est envoyé ("non_configure"). Une erreur n'interrompt jamais la saisie :
 * l'appelant journalise le seul type d'erreur.
 */
/**
 * Remontée mise en attente le 08/12/2026, réactivée le 10/12/2026 par Christel Lacome (liaison dans les deux
 * sens, avec validation dans chaque sens). Sans jeton SUIVI_AIRTABLE_PAT, rien n'est envoyé.
 */
export const REMONTEE_SUIVI_ACTIVE = true;

export async function proposerAuSuivi(ev: NouvelEvenement): Promise<"propose" | "non_configure" | "en_attente"> {
  if (!REMONTEE_SUIVI_ACTIVE) return "en_attente";
  const pat = process.env.SUIVI_AIRTABLE_PAT;
  if (!pat) return "non_configure";
  const reponse = await fetch(`https://api.airtable.com/v0/${SUIVI.BASE_ID}/${SUIVI.TABLE_ENTREES}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: entreeSuivi(ev, process.env.APP_URL), returnFieldsByFieldId: true }),
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`Suivi PENA : écriture HTTP ${reponse.status}`);
  return "propose";
}

/** Sujets de l'app de suivi dont le journal est proposé à la reprise : le sujet SOLREM (unité de finition du rejet 2). */
export const SUJETS_REPRIS = [SUIVI.TACHE_SOLREM];

async function lireSuivi(chemin: string, pat: string): Promise<{ records: { id: string; fields: Record<string, unknown> }[]; offset?: string }> {
  const reponse = await fetch(`https://api.airtable.com/v0/${SUIVI.BASE_ID}/${chemin}`, {
    headers: { Authorization: `Bearer ${pat}` },
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`Suivi PENA : lecture HTTP ${reponse.status}`);
  const corps = (await reponse.json()) as { id?: string; fields?: Record<string, unknown>; records?: { id: string; fields: Record<string, unknown> }[]; offset?: string };
  return corps.records ? { records: corps.records, offset: corps.offset } : { records: [{ id: corps.id ?? "", fields: corps.fields ?? {} }] };
}

/**
 * Entrées du journal des actions des sujets repris (lecture seule, jeton SUIVI_AIRTABLE_PAT).
 * null = lecture non configurée (pas de jeton). Une erreur est levée pour l'appelant, qui n'en journalise que le type.
 */
export async function lireJournalSuivi(): Promise<EntreeSuivi[] | null> {
  const pat = process.env.SUIVI_AIRTABLE_PAT;
  if (!pat) return null;
  const ids = new Set<string>();
  for (const sujet of SUJETS_REPRIS) {
    const { records } = await lireSuivi(`${SUIVI_JOURNAL.TABLE_TACHES}/${sujet}?returnFieldsByFieldId=true`, pat);
    const liens = records[0]?.fields[SUIVI_JOURNAL.TACHE_JOURNAL];
    if (Array.isArray(liens)) for (const l of liens) if (typeof l === "string") ids.add(l);
  }
  const entrees: EntreeSuivi[] = [];
  const liste = [...ids];
  // Lecture par lots (formule RECORD_ID), pour ne lire que les entrées des sujets repris.
  for (let i = 0; i < liste.length; i += 40) {
    const formule = `OR(${liste.slice(i, i + 40).map((id) => `RECORD_ID()='${id}'`).join(",")})`;
    let offset: string | undefined;
    do {
      const q = new URLSearchParams({ returnFieldsByFieldId: "true", filterByFormula: formule, pageSize: "100", ...(offset ? { offset } : {}) });
      const r = await lireSuivi(`${SUIVI_JOURNAL.TABLE}?${q}`, pat);
      for (const e of r.records) {
        const x = versEntreeSuivi(e.id, e.fields);
        if (x) entrees.push(x);
      }
      offset = r.offset;
    } while (offset);
  }
  return entrees;
}
