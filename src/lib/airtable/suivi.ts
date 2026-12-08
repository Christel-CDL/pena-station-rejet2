import "server-only";
import type { NouvelEvenement } from "@/lib/exploitation";
import { SUIVI, entreeSuivi } from "@/lib/journal-auto";

/**
 * Propose un événement à l'app de suivi PENA (file « Entrées à valider », jamais le journal directement).
 * Jeton distinct, côté serveur : SUIVI_AIRTABLE_PAT, limité à l'écriture dans cette table.
 * Sans jeton, rien n'est envoyé ("non_configure"). Une erreur n'interrompt jamais la saisie :
 * l'appelant journalise le seul type d'erreur.
 */
export async function proposerAuSuivi(ev: NouvelEvenement): Promise<"propose" | "non_configure"> {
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
