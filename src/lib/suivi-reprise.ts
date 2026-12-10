// Reprise au journal d'exploitation des comptes rendus de l'app de suivi PENA (décision de Christel Lacome
// du 10/12/2026 : les deux applications se renvoient l'information, avec validation dans chaque sens).
// Sens suivi → rejet 2 : l'administratrice voit les entrées du journal du sujet SOLREM de l'app de suivi,
// et choisit ce qu'elle reprend au journal d'exploitation, après relecture (noms de personnes et dossier ICPE
// retirés : le journal du rejet 2 est vu par SOLREM). Rien n'est repris automatiquement. Module pur, testé.
import type { EvenementJournal } from "@/lib/airtable/mesures-regles";
import type { NouvelEvenement } from "@/lib/exploitation";
import { validerEvenement } from "@/lib/exploitation";
import { dateLongue } from "@/lib/format";
import { decalerJours } from "@/lib/saisie-regles";

// App de suivi PENA, base app6sehe4hMHO1NXe : table JOURNAL DES ACTIONS et lien vers le sujet (TÂCHES).
export const SUIVI_JOURNAL = {
  TABLE: "tbleeo7rGuwrh01J3",
  TABLE_TACHES: "tbl08JtLokfU4MA9U",
  TACHE_JOURNAL: "fld2j62ZjircOi6LF", // TÂCHES → JOURNAL DES ACTIONS
  CHAMPS: {
    DESCRIPTION: "fldRF7TkYL1CUeJSR",
    DATE: "fldaVSG6YWXCzhb30",
    ORIGINE: "fldb9IhUxNickiifo",
  },
} as const;

/** Entrées des 30 derniers jours seulement : au-delà, une entrée non reprise est considérée comme écartée. */
export const FENETRE_REPRISE_JOURS = 30;

/** Repère écrit dans la source de l'événement repris : sert au dédoublonnage (« réf. suivi rec… »). */
export const prefixeRef = "réf. suivi ";

export type EntreeSuivi = { id: string; date: string; texte: string; origine: string };

const t = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");

/** Date (jour, heure de Paris) d'une date-heure ISO d'Airtable. */
export function jourParis(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function versEntreeSuivi(id: string, c: Record<string, unknown>): EntreeSuivi | null {
  const C = SUIVI_JOURNAL.CHAMPS;
  const date = jourParis(t(c[C.DATE]));
  const texte = t(c[C.DESCRIPTION]).trim();
  if (!date || !texte) return null;
  return { id, date, texte, origine: t(c[C.ORIGINE]) };
}

/** Une entrée née d'un envoi de cette application (« [Station du rejet 2] … ») ne revient pas : pas de boucle. */
export function vientDuRejet2(e: EntreeSuivi): boolean {
  return e.texte.startsWith("[Station du rejet 2]");
}

/** Entrées à proposer : récentes, pas déjà reprises, pas nées de cette application ; les plus récentes d'abord. */
export function entreesAReprendre(entrees: EntreeSuivi[], journal: Pick<EvenementJournal, "source">[], aujourdhui: string): EntreeSuivi[] {
  const debut = decalerJours(aujourdhui, -FENETRE_REPRISE_JOURS);
  const reprises = new Set(
    journal.flatMap((e) => [...e.source.matchAll(/réf\. suivi (rec[A-Za-z0-9]{14})/g)].map((m) => m[1])),
  );
  return entrees
    .filter((e) => e.date >= debut && e.date <= aujourdhui && !reprises.has(e.id) && !vientDuRejet2(e))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Source fixée par le serveur (jamais saisie) : date du compte rendu et référence de l'entrée du suivi. */
export function sourceReprise(e: EntreeSuivi): string {
  return `App de suivi PENA, compte rendu du ${dateLongue(e.date)} (${prefixeRef}${e.id})`;
}

/**
 * Événement repris, relu par l'administratrice : titre, type, statut, description et incidence viennent du
 * formulaire ; date et source viennent de l'entrée du suivi. Contrôles identiques à un ajout manuel.
 */
export function evenementDeReprise(
  brut: Record<string, string>,
  e: EntreeSuivi,
  aujourdhui: string,
): { ok: true; valeur: NouvelEvenement } | { ok: false; erreur: string } {
  const v = validerEvenement({ ...brut, date: e.date, source: sourceReprise(e), commentaire: "" }, aujourdhui);
  if (!v.ok) return v;
  if (!v.valeur.description) return { ok: false, erreur: "Écrivez la description reprise (sans nom de personne ni élément du dossier ICPE)." };
  return v;
}
