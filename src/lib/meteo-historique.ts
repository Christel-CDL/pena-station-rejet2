// Historique des prévisions de pluie dans la table MÉTÉO (demande de C. Lacome du 17/12/2026) : règles pures, testées.
import { METEO_FIELDS as M } from "@/lib/airtable/constants";
import type { Meteo } from "@/lib/exploitation";
import type { Prevision } from "@/lib/meteo-debit";
import { runsHeureParis } from "@/lib/meteofrance-regles";

/** « 17/12/2026 à 14:05 », heure de Paris. */
export function horodatageParis(d: Date = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} à ${p.hour}:${p.minute}`;
}

/** La ligne porte déjà une prévision (saisie à la main ou enregistrée plus tôt) : elle n'est jamais réécrite. */
export function aDejaUnePrevision(ligne: Meteo | undefined): boolean {
  return !!ligne && ((ligne.previsionJour ?? null) !== null || ligne.previsions.some((p) => p !== null));
}

const dixieme = (v: number | null | undefined) => (typeof v === "number" ? Math.round(v * 10) / 10 : undefined);

export type EcritureHistorique = { id: string | null; champs: Record<string, unknown> };

/**
 * Écriture à faire dans MÉTÉO pour garder la prévision du jour, ou null s'il n'y a rien à écrire :
 * - seulement une prévision Météo-France établie aujourd'hui et qui commence aujourd'hui (journée en cours, J+1 à J+3) ;
 * - une seule fois par jour : la première prévision obtenue est gardée, jamais remplacée ;
 * - ligne du jour complétée si elle existe (pluie de Mérignac déjà importée, par exemple), créée sinon.
 * Valeurs au dixième de mm, comme à l'écran. La source cite les calculs utilisés et l'heure d'enregistrement.
 */
export function ecritureHistorique(
  prevision: Prevision,
  runs: string[],
  aujourdhui: string,
  meteo: Meteo[],
  horodatage: string,
): EcritureHistorique | null {
  if (prevision.date !== aujourdhui || prevision.debut !== aujourdhui) return null;
  if (prevision.jours.every((p) => p === null)) return null;
  const ligne = meteo.find((m) => m.date === aujourdhui);
  if (aDejaUnePrevision(ligne)) return null;
  const texte = `Météo-France, modèle ARPEGE, calcul du ${runsHeureParis(runs)} (heure de Paris), secteur de Mérignac ; enregistrée par l'application le ${horodatage}`;
  const source = ligne?.source ? `${ligne.source} ; prévision : ${texte}` : `Prévision : ${texte}`;
  const [j0, j1, j2, j3] = prevision.jours;
  const champs: Record<string, unknown> = {
    [M.PREVISION_J0]: dixieme(j0),
    [M.PREVISION_J1]: dixieme(j1),
    [M.PREVISION_J2]: dixieme(j2),
    [M.PREVISION_J3]: dixieme(j3),
    [M.SOURCE]: source,
  };
  if (!ligne?.id) {
    champs[M.JOUR] = aujourdhui;
    champs[M.DATE] = aujourdhui;
  }
  return { id: ligne?.id ?? null, champs };
}
