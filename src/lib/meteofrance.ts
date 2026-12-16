import "server-only";
import {
  POINT_PREVISION,
  couverturesAEssayer,
  couverturesDepuisCapacites,
  echeancesDuJour,
  joursPrevus,
  pluieDuJour,
  valeurPoint,
} from "@/lib/meteofrance-regles";
import type { Prevision } from "@/lib/meteo-debit";

/**
 * Service WCS ARPEGE 0,1° Europe du portail public de Météo-France. Modifiable par METEOFRANCE_WCS_URL
 * si Météo-France change l'adresse. La clé (METEOFRANCE_API_KEY) reste côté serveur, jamais affichée ni journalisée.
 */
const WCS_DEFAUT = "https://public-api.meteofrance.fr/public/arpege/1.0/wcs/MF-NWP-GLOBAL-ARPEGE-01-EUROPE-WCS";
/** Prévision conservée une heure dans le cache serveur : ARPEGE tourne toutes les 6 h. */
const CACHE_S = 3600;

export type ResultatPrevision =
  | { etat: "ok"; prevision: Prevision; run: string }
  | { etat: "non_configure" }
  | { etat: "erreur"; motif: string };

async function appeler(base: string, cle: string, params: [string, string][]): Promise<string> {
  const qs = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const reponse = await fetch(`${base}/${params.find(([k]) => k === "request")?.[1] ?? ""}?${qs}`, {
    headers: { apikey: cle, accept: "*/*" },
    next: { revalidate: CACHE_S },
    signal: AbortSignal.timeout(15_000),
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse.text();
}

/**
 * Pluie prévue J+1 à J+3 au point Bordeaux-Mérignac, journées de 00 h à 24 h TU.
 * Essaie le run ARPEGE le plus récent, puis les précédents si une échéance manque encore.
 */
export async function lirePrevisionMeteoFrance(aujourdhui: string): Promise<ResultatPrevision> {
  const cle = process.env.METEOFRANCE_API_KEY;
  if (!cle) return { etat: "non_configure" };
  const base = (process.env.METEOFRANCE_WCS_URL || WCS_DEFAUT).replace(/\/$/, "");
  const commun: [string, string][] = [["service", "WCS"], ["version", "2.0.1"]];

  let capacites: string;
  try {
    capacites = await appeler(base, cle, [...commun, ["request", "GetCapabilities"]]);
  } catch (e) {
    return { etat: "erreur", motif: `liste des runs illisible (${e instanceof Error ? e.message : "erreur inconnue"})` };
  }
  const candidates = couverturesAEssayer(couverturesDepuisCapacites(capacites));
  if (candidates.length === 0) return { etat: "erreur", motif: "aucune couverture de précipitations publiée" };

  const jours = joursPrevus(aujourdhui);
  let meilleure: { prevision: Prevision; run: string; connus: number } | null = null;
  let derniereErreur = "";
  for (const c of candidates) {
    const valeurs = new Map<string, number | null>();
    const lire = async (echeance: string) => {
      if (valeurs.has(echeance) || echeance === c.run) return;
      try {
        const xml = await appeler(base, cle, [
          ...commun,
          ["request", "GetCoverage"],
          ["coverageid", c.id],
          ["subset", `time(${echeance})`],
          ["subset", `lat(${POINT_PREVISION.latitude})`],
          ["subset", `long(${POINT_PREVISION.longitude})`],
          ["format", "application/wmo-grib"],
        ]);
        valeurs.set(echeance, valeurPoint(xml));
      } catch (e) {
        derniereErreur = e instanceof Error ? e.message : "erreur inconnue";
        valeurs.set(echeance, null);
      }
    };
    const pluies = [] as (number | null)[];
    for (const jour of jours) {
      const echeances = echeancesDuJour(c, jour);
      if (!echeances) { pluies.push(null); continue; }
      // Séquentiel : le portail limite le nombre d'appels par minute.
      for (const e of echeances) await lire(e);
      pluies.push(pluieDuJour(c, echeances, valeurs));
    }
    const connus = pluies.filter((p) => p !== null).length;
    const total = connus === 3 ? (pluies as number[]).reduce((s, p) => s + p, 0) : null;
    const prevision: Prevision = {
      date: aujourdhui,
      source: `Météo-France, modèle ARPEGE, run du ${c.run.slice(8, 10)}/${c.run.slice(5, 7)} à ${c.run.slice(11, 13)} h TU, point ${POINT_PREVISION.libelle}`,
      jours: [pluies[0], pluies[1], pluies[2]],
      total,
    };
    if (!meilleure || connus > meilleure.connus) meilleure = { prevision, run: c.run, connus };
    if (connus === 3) break;
  }
  if (!meilleure || meilleure.connus === 0) {
    return { etat: "erreur", motif: `aucune échéance lisible${derniereErreur ? ` (${derniereErreur})` : ""}` };
  }
  return { etat: "ok", prevision: meilleure.prevision, run: meilleure.run };
}
