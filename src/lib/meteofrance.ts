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
 * forecast.py, clients.py). Modifiable par METEOFRANCE_WCS_URL. Accès : METEOFRANCE_APPLICATION_ID ou METEOFRANCE_CLIENT_ID + METEOFRANCE_CLIENT_SECRET (jeton OAuth2
 * demandé à portail-api.meteofrance.fr/token, comme meteole) ou, à défaut, METEOFRANCE_API_KEY. Ces valeurs restent
 * côté serveur, jamais affichées ni journalisées.
 */
const WCS_DEFAUT = "https://public-api.meteofrance.fr/public/arpege/1.0/wcs/MF-NWP-GLOBAL-ARPEGE-01-EUROPE-WCS";
/** Prévision conservée une heure dans le cache serveur : ARPEGE tourne toutes les 6 h. */
const CACHE_S = 3600;

export type ResultatPrevision =
  | { etat: "ok"; prevision: Prevision; run: string }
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
