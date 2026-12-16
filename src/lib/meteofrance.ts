import "server-only";
import {
  POINT_PREVISION,
  couverturesAEssayer,
  couverturesDepuisCapacites,
  echeancesDuJour,
  horizonSecondes,
  joursPrevus,
  pluieDuJour,
  pointDeGrille,
  valeurGrib,
  valeurPoint,
} from "@/lib/meteofrance-regles";
import type { Prevision } from "@/lib/meteo-debit";

/**
 * Service WCS ARPEGE 0,1° Europe du portail public de Météo-France. Serveur affiché par le portail (16/12/2026) :
 * https://public-api.meteofrance.fr/public/arpege/1.0 ; chemin du service, en-tête « apikey », échéance en secondes
 * depuis le run et point de grille : comme la bibliothèque meteole de la MAIF (github.com/MAIF/meteole, _arpege.py,
 * forecast.py, clients.py). Modifiable par METEOFRANCE_WCS_URL. La clé (METEOFRANCE_API_KEY) reste côté serveur,
 * jamais affichée ni journalisée.
 */
const WCS_DEFAUT = "https://public-api.meteofrance.fr/public/arpege/1.0/wcs/MF-NWP-GLOBAL-ARPEGE-01-EUROPE-WCS";
/** Prévision conservée une heure dans le cache serveur : ARPEGE tourne toutes les 6 h. */
const CACHE_S = 3600;

export type ResultatPrevision =
  | { etat: "ok"; prevision: Prevision; run: string }
  | { etat: "non_configure" }
  | { etat: "erreur"; motif: string };

async function requete(base: string, cle: string, params: [string, string][]): Promise<Response> {
  // L'opération (GetCapabilities, GetCoverage) fait partie du chemin, pas des paramètres.
  const operation = params.find(([k]) => k === "request")?.[1] ?? "";
  const qs = params.filter(([k]) => k !== "request").map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const reponse = await fetch(`${base}/${operation}?${qs}`, {
    headers: { apikey: cle, accept: "*/*" },
    next: { revalidate: CACHE_S },
    signal: AbortSignal.timeout(15_000),
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse;
}

async function appeler(base: string, cle: string, params: [string, string][]): Promise<string> {
  return (await requete(base, cle, params)).text();
}

/** Valeur au point : la réponse peut être un message GRIB2 ou un XML GML selon le service. */
async function lireValeur(base: string, cle: string, params: [string, string][]): Promise<number | null> {
  const octets = new Uint8Array(await (await requete(base, cle, params)).arrayBuffer());
  return valeurGrib(octets) ?? valeurPoint(new TextDecoder().decode(octets));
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
        const lat = pointDeGrille(POINT_PREVISION.latitude);
        const lon = pointDeGrille(POINT_PREVISION.longitude);
        valeurs.set(echeance, await lireValeur(base, cle, [
          ...commun,
          ["request", "GetCoverage"],
          ["coverageid", c.id],
          ["subset", `time(${horizonSecondes(c, echeance)})`],
          ["subset", `lat(${lat},${lat})`],
          ["subset", `long(${lon},${lon})`],
          ["format", "application/wmo-grib"],
        ]));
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
