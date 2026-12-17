import "server-only";
import {
  POINT_PREVISION,
  accesMeteoFrance,
  motifReponseJeton,
  type AccesMeteoFrance,
  couverturesAEssayer,
  couverturesDepuisCapacites,
  echeancesDuJour,
  horizonSecondes,
  joursAvecAujourdhui,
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
 * forecast.py, clients.py). Modifiable par METEOFRANCE_WCS_URL. Accès : METEOFRANCE_APPLICATION_ID ou METEOFRANCE_CLIENT_ID + METEOFRANCE_CLIENT_SECRET (jeton OAuth2
 * demandé à portail-api.meteofrance.fr/token, comme meteole) ou, à défaut, METEOFRANCE_API_KEY. Ces valeurs restent
 * côté serveur, jamais affichées ni journalisées.
 */
const WCS_DEFAUT = "https://public-api.meteofrance.fr/public/arpege/1.0/wcs/MF-NWP-GLOBAL-ARPEGE-01-EUROPE-WCS";
/** Prévision conservée une heure dans le cache serveur : ARPEGE tourne toutes les 6 h. */
const CACHE_S = 3600;

export type ResultatPrevision =
  | { etat: "ok"; prevision: Prevision; runs: string[] }
  | { etat: "non_configure" }
  | { etat: "erreur"; motif: string };

/** Authentification : clé API (en-tête apikey) ou jeton OAuth2 obtenu avec les identifiants Basic. */
type Acces = AccesMeteoFrance;

const TOKEN_URL = "https://portail-api.meteofrance.fr/token";
/** Jeton OAuth2 en mémoire du serveur : valable 1 h, renouvelé à 50 min ou dès un refus 401. */
let jetonCache: { valeur: string; expire: number; pour: string } | null = null;

async function jeton(applicationId: string, renouveler = false): Promise<string> {
  if (!renouveler && jetonCache && jetonCache.pour === applicationId && Date.now() < jetonCache.expire) return jetonCache.valeur;
  const reponse = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${applicationId}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!reponse.ok) throw new Error(`jeton refusé, HTTP ${reponse.status}`);
  const texte = await reponse.text();
  let corps: { access_token?: string; expires_in?: number };
  try {
    corps = JSON.parse(texte) as typeof corps;
  } catch {
    throw new Error(motifReponseJeton(reponse.status, reponse.headers.get("content-type"), texte));
  }
  if (!corps.access_token) throw new Error("jeton absent de la réponse");
  const duree = Math.min(corps.expires_in ?? 3600, 3600);
  jetonCache = { valeur: corps.access_token, expire: Date.now() + Math.max(60, duree - 600) * 1000, pour: applicationId };
  return corps.access_token;
}

async function requete(base: string, acces: Acces, params: [string, string][]): Promise<Response> {
  // L'opération (GetCapabilities, GetCoverage) fait partie du chemin, pas des paramètres.
  const operation = params.find(([k]) => k === "request")?.[1] ?? "";
  const qs = params.filter(([k]) => k !== "request").map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const envoyer = async (renouveler: boolean) =>
    fetch(`${base}/${operation}?${qs}`, {
      headers: {
        accept: "*/*",
        ...("cle" in acces ? { apikey: acces.cle } : { Authorization: `Bearer ${await jeton(acces.applicationId, renouveler)}` }),
      },
      next: { revalidate: CACHE_S },
      signal: AbortSignal.timeout(15_000),
    });
  let reponse = await envoyer(false);
  // Jeton expiré ou invalidé : un seul nouvel essai avec un jeton neuf.
  if (reponse.status === 401 && "applicationId" in acces) reponse = await envoyer(true);
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse;
}

async function appeler(base: string, cle: Acces, params: [string, string][]): Promise<string> {
  return (await requete(base, cle, params)).text();
}

/** Valeur au point : la réponse peut être un message GRIB2 ou un XML GML selon le service. */
async function lireValeur(base: string, cle: Acces, params: [string, string][]): Promise<number | null> {
  const octets = new Uint8Array(await (await requete(base, cle, params)).arrayBuffer());
  return valeurGrib(octets) ?? valeurPoint(new TextDecoder().decode(octets));
}

/**
 * Pluie prévue J+1 à J+3 au point Bordeaux-Mérignac, journées de 00 h à 24 h TU.
 * Essaie le run ARPEGE le plus récent, puis les précédents si une échéance manque encore.
 */
export async function lirePrevisionMeteoFrance(aujourdhui: string): Promise<ResultatPrevision> {
  // Ordre de préférence et nettoyage : voir accesMeteoFrance. Ce sont des secrets : jamais affichés ni journalisés.
  const lecture = accesMeteoFrance(process.env);
  if (!lecture) return { etat: "non_configure" };
  if ("malForme" in lecture) return { etat: "erreur", motif: lecture.malForme };
  const cle: Acces = lecture;
  // Jeton demandé d'abord, pour que l'étape en échec soit nommée correctement à l'écran.
  if ("applicationId" in cle) {
    try {
      await jeton(cle.applicationId);
    } catch (e) {
      return { etat: "erreur", motif: `jeton d'accès non obtenu (${e instanceof Error ? e.message : "erreur inconnue"})` };
    }
  }
  const base = (process.env.METEOFRANCE_WCS_URL || WCS_DEFAUT).replace(/\/$/, "");
  const commun: [string, string][] = [["service", "WCS"], ["version", "2.0.1"]];

  let capacites: string;
  try {
    // « language » est obligatoire pour GetCapabilities d'après la description OpenAPI du portail (swagger ARPEGE 1.0).
    capacites = await appeler(base, cle, [...commun, ["request", "GetCapabilities"], ["language", "eng"]]);
  } catch (e) {
    return { etat: "erreur", motif: `liste des runs illisible (${e instanceof Error ? e.message : "erreur inconnue"})` };
  }
  // Quatre runs au plus : le run de 0 h TU du jour, seul à couvrir la journée en cours, est parmi eux (runs toutes les 6 h).
  const candidates = couverturesAEssayer(couverturesDepuisCapacites(capacites), 4);
  if (candidates.length === 0) return { etat: "erreur", motif: "aucune couverture de précipitations publiée" };

  // Chaque journée est prise dans le run le plus récent qui la couvre entièrement (0 h à 24 h TU) : J+1 à J+3 dans le
  // dernier run, la journée en cours dans le run de 0 h TU du jour. Les runs qui ne couvrent aucun jour manquant ne coûtent
  // aucun appel.
  const jours = joursAvecAujourdhui(aujourdhui);
  const pluies: (number | null)[] = jours.map(() => null);
  const runsUtilises = new Set<string>();
  let derniereErreur = "";
  const lat = pointDeGrille(POINT_PREVISION.latitude);
  const lon = pointDeGrille(POINT_PREVISION.longitude);
  for (const c of candidates) {
    if (pluies.every((p) => p !== null)) break;
    const valeurs = new Map<string, number | null>();
    const lire = async (echeance: string) => {
      if (valeurs.has(echeance) || echeance === c.run) return;
      try {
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
    for (const [i, jour] of jours.entries()) {
      if (pluies[i] !== null) continue;
      const echeances = echeancesDuJour(c, jour);
      if (!echeances) continue;
      // Séquentiel : le portail limite le nombre d'appels par minute.
      for (const e of echeances) await lire(e);
      const p = pluieDuJour(c, echeances, valeurs);
      if (p !== null) { pluies[i] = p; runsUtilises.add(c.run); }
    }
  }
  if (pluies.every((p) => p === null)) {
    return { etat: "erreur", motif: `aucune échéance lisible${derniereErreur ? ` (${derniereErreur})` : ""}` };
  }
  const runs = [...runsUtilises].sort();
  const total = pluies.every((p) => p !== null) ? (pluies as number[]).reduce((s, p) => s + p, 0) : null;
  const prevision: Prevision = {
    date: aujourdhui,
    debut: aujourdhui,
    source: `Météo-France, modèle ARPEGE, ${runs.map((r) => `run du ${r.slice(8, 10)}/${r.slice(5, 7)} à ${r.slice(11, 13)} h TU`).join(" et ")}, point ${POINT_PREVISION.libelle}`,
    jours: pluies,
    total,
  };
  return { etat: "ok", prevision, runs };
}
