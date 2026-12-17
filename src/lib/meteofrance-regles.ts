// Prévision de pluie J+1 à J+3 depuis l'API publique de Météo-France (portail-api.meteofrance.fr),
// modèle ARPEGE 0,1° Europe, service WCS 2.0.1 (choix de Christel Lacome, 16/12/2026).
// Ce fichier ne contient que des règles pures, testées, sans accès réseau (voir meteofrance.ts).

/** Point de calcul : station Météo-France Bordeaux-Mérignac (33281001), déjà utilisée pour la pluie observée (table MÉTÉO). */
export const POINT_PREVISION = { latitude: 44.830667, longitude: -0.691333, libelle: "Bordeaux-Mérignac (33281001)" } as const;

/** Authentification au portail : clé API (en-tête apikey) ou identifiants Basic pour obtenir le jeton OAuth2. */
export type AccesMeteoFrance = { cle: string } | { applicationId: string };

/** Accès utilisable, ou valeur saisie mal formée (motif sans jamais reprendre la valeur, qui est un secret). */
export type LectureAcces = AccesMeteoFrance | { malForme: string };

/**
 * Nettoie une valeur collée depuis le portail : espaces et retours à la ligne, guillemets ou apostrophes autour,
 * « Authorization: » et « Basic » recopiés avec la valeur. Le pare-feu de Météo-France rejette sinon la demande de jeton
 * par une page HTML « Request Rejected » (constaté le 17/12/2026 : guillemet final, mot Basic, point, caractère hors base64).
 */
export function nettoyerValeur(brut: string | undefined): string {
  let v = (brut ?? "").replace(/\s+/g, "");
  for (let i = 0; i < 3; i++) {
    v = v.replace(/^["'`]+|["'`]+$/g, "").replace(/^-H/i, "").replace(/^["'`]+/, "").replace(/^Authorization:/i, "").replace(/^Basic/i, "");
  }
  return v;
}

/** Clé API du portail : jeton JWT (trois parties séparées par des points, commence par « eyJ »). */
const RE_JWT = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
const RE_BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Vérifie qu'une valeur Basic est du base64 qui se décode en « identifiant:secret » (RFC 7617). */
function controleBasic(v: string, nom: string): string | null {
  if (RE_JWT.test(v)) return null; // traité à part : c'est une clé API
  if (!RE_BASE64.test(v) || v.replace(/=+$/, "").length % 4 === 1) {
    return `${nom} mal formé : caractère inattendu (${v.length} caractères). Copier seulement ce qui suit « Basic » dans le champ curl, sans guillemet`;
  }
  const decode = Buffer.from(v, "base64").toString("utf8");
  if (!decode.includes(":")) return `${nom} mal formé : il ne contient pas l'identifiant et le secret de l'application (${v.length} caractères)`;
  return null;
}

/**
 * Accès à partir des variables d'environnement, par ordre de préférence :
 * 1. METEOFRANCE_APPLICATION_ID : valeur qui suit « Authorization: Basic » dans le champ curl du tableau de bord du portail ;
 *    une clé API (JWT) collée là par erreur est reconnue et utilisée comme clé API ;
 * 2. METEOFRANCE_CLIENT_ID et METEOFRANCE_CLIENT_SECRET (consumer key et consumer secret), encodés ici en Basic
 *    « id:secret » (RFC 6749 § 2.3.1, RFC 7617) ;
 * 3. METEOFRANCE_API_KEY : clé API longue, envoyée telle quelle.
 * null = non configuré (un seul des deux identifiants ne suffit pas). { malForme } = valeur présente mais inutilisable.
 */
export function accesMeteoFrance(env: Record<string, string | undefined>): LectureAcces | null {
  const applicationId = nettoyerValeur(env.METEOFRANCE_APPLICATION_ID);
  if (applicationId) {
    if (RE_JWT.test(applicationId)) return { cle: applicationId };
    const motif = controleBasic(applicationId, "METEOFRANCE_APPLICATION_ID");
    return motif ? { malForme: motif } : { applicationId };
  }
  const id = nettoyerValeur(env.METEOFRANCE_CLIENT_ID);
  const secret = nettoyerValeur(env.METEOFRANCE_CLIENT_SECRET);
  if (id && secret) return { applicationId: Buffer.from(`${id}:${secret}`, "utf8").toString("base64") };
  const cle = nettoyerValeur(env.METEOFRANCE_API_KEY);
  return cle ? { cle } : null;
}

/**
 * Motif lisible pour une réponse non JSON du service de jeton. Le pare-feu de Météo-France répond « 200 » avec une page HTML
 * « Request Rejected » quand l'en-tête d'authentification est mal formé ; aucun extrait de la page n'est repris (elle porte
 * un numéro de support propre à la requête).
 */
export function motifReponseJeton(statut: number, typeContenu: string | null, corps: string): string {
  const titre = /<title>\s*([^<]{1,80}?)\s*<\/title>/i.exec(corps)?.[1];
  if (titre && /request rejected/i.test(titre)) {
    return `demande de jeton rejetée par le pare-feu de Météo-France (HTTP ${statut}) : identifiant d'application mal copié`;
  }
  return `réponse inattendue du service de jeton (HTTP ${statut}, ${typeContenu ?? "type inconnu"})`;
}

/** Préfixe des couvertures de précipitations totales au sol (WCS Météo-France). */
export const PREFIXE_PRECIPITATIONS = "TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE___";

/**
 * Couverture WCS de précipitations : identifiant, heure du run (ISO UTC) et durée de cumul en heures.
 * cumulH = null : cumul depuis le début du run (pas de suffixe _PTnH dans l'identifiant).
 */
export type Couverture = { id: string; run: string; cumulH: number | null };

const RE_COUVERTURE = /^TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE___(\d{4}-\d{2}-\d{2})T(\d{2})\.(\d{2})\.(\d{2})Z(?:_PT(\d+)H)?$/;

/** Lit un identifiant de couverture de précipitations ; null si ce n'en est pas un. */
export function lireCouverture(id: string): Couverture | null {
  const m = RE_COUVERTURE.exec(id.trim());
  if (!m) return null;
  return { id: id.trim(), run: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, cumulH: m[5] ? Number(m[5]) : null };
}

/** Identifiants de couverture listés par GetCapabilities (balises wcs:CoverageId). */
export function couverturesDepuisCapacites(xml: string): Couverture[] {
  const ids = [...xml.matchAll(/<(?:wcs:)?CoverageId>\s*([^<]+?)\s*<\/(?:wcs:)?CoverageId>/g)].map((m) => m[1]);
  return [...new Set(ids)].map(lireCouverture).filter((c): c is Couverture => c !== null);
}

/**
 * Couvertures à essayer, run le plus récent d'abord. Pour un même run, on garde le cumul qui demande le moins
 * d'appels par journée (quota du portail) : 24 h (1), 12 h ou cumul depuis le run (2), 6 h (4), 3 h (8), 1 h (24).
 */
export function couverturesAEssayer(couvertures: Couverture[], max = 3): Couverture[] {
  const rang = (c: Couverture) => (c.cumulH === null ? 2 : 24 / c.cumulH);
  const utilisables = couvertures.filter((c) => c.cumulH === null || 24 % c.cumulH === 0);
  const parRun = new Map<string, Couverture>();
  for (const c of utilisables) {
    const actuel = parRun.get(c.run);
    if (!actuel || rang(c) < rang(actuel)) parRun.set(c.run, c);
  }
  return [...parRun.values()].sort((a, b) => b.run.localeCompare(a.run)).slice(0, max);
}

/**
 * Valeur numérique d'une réponse GetCoverage sur un point (XML GML : tupleList ou doubleOrNilReasonTupleList).
 * null si la réponse n'en contient pas.
 */
export function valeurPoint(xml: string): number | null {
  const m = /<(?:gml:)?(?:doubleOrNilReasonTupleList|tupleList)[^>]*>\s*([^<]+?)\s*<\//.exec(xml);
  if (!m) return null;
  const v = Number(m[1].trim().split(/[\s,]+/)[0]);
  return Number.isFinite(v) ? v : null;
}

/** Point de grille le plus proche (pas de 0,1° pour ARPEGE Europe), comme le fait la bibliothèque meteole (MAIF). */
export function pointDeGrille(coord: number, pas = 0.1): number {
  return Number((Math.round(coord / pas) * pas).toFixed(4));
}

/** Échéance exprimée comme l'attend le service WCS : secondes écoulées depuis le run (subset time). */
export function horizonSecondes(c: Couverture, echeance: string): number {
  return Math.round((Date.parse(echeance) - Date.parse(c.run)) / 1000);
}

/**
 * Valeur d'un message GRIB2 limité à un point (compactage simple, gabarit 5.0) : Y = (R + X × 2^E) / 10^D.
 * null si le message n'est pas lisible ainsi.
 */
export function valeurGrib(octets: Uint8Array): number | null {
  if (octets.length < 16 || String.fromCharCode(...octets.slice(0, 4)) !== "GRIB" || octets[7] !== 2) return null;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const signe16 = (o: number) => { const v = vue.getUint16(o); return v & 0x8000 ? -(v & 0x7fff) : v; };
  let o = 16;
  let R = 0, E = 0, D = 0, bits = 0, gabarit = -1;
  while (o + 5 <= octets.length) {
    if (String.fromCharCode(...octets.slice(o, o + 4)) === "7777") break;
    const longueur = vue.getUint32(o);
    const section = octets[o + 4];
    if (longueur < 5) return null;
    if (section === 5) {
      gabarit = vue.getUint16(o + 9);
      R = vue.getFloat32(o + 11);
      E = signe16(o + 15);
      D = signe16(o + 17);
      bits = octets[o + 19];
    } else if (section === 7) {
      if (gabarit !== 0) return null;
      let X = 0;
      if (bits > 0) {
        if (bits > 32) return null;
        for (let b = 0; b < bits; b++) {
          const octet = octets[o + 5 + (b >> 3)];
          if (octet === undefined) return null;
          X = X * 2 + ((octet >> (7 - (b & 7))) & 1);
        }
      }
      const v = (R + X * 2 ** E) / 10 ** D;
      return Number.isFinite(v) ? v : null;
    }
    o += longueur;
  }
  return null;
}

const HEURE_MS = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const ajouterJours = (dateIso: string, n: number) => new Date(Date.parse(`${dateIso}T00:00:00Z`) + n * 24 * HEURE_MS).toISOString().slice(0, 10);

/** Les trois jours J+1, J+2, J+3 (AAAA-MM-JJ) après la date du jour donnée. */
export function joursPrevus(aujourdhui: string): [string, string, string] {
  return [ajouterJours(aujourdhui, 1), ajouterJours(aujourdhui, 2), ajouterJours(aujourdhui, 3)];
}

/** Journée en cours puis J+1 à J+3 (demande du 17/12/2026 : la prévision du jour est affichée aussi). */
export function joursAvecAujourdhui(aujourdhui: string): string[] {
  return [aujourdhui, ...joursPrevus(aujourdhui)];
}

/** Liste de `n` journées consécutives à partir de `debut`. */
export function joursDepuis(debut: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => ajouterJours(debut, i));
}

/**
 * Échéances (ISO UTC) à demander pour couvrir la journée `jour`, de 00 h à 24 h TU.
 * - cumul de n heures : une échéance toutes les n heures, de 00 h + n à 24 h (chaque valeur = pluie des n heures écoulées) ;
 * - cumul depuis le run : 00 h et 24 h (la pluie du jour est la différence ; à 00 h, 0 si c'est l'heure du run).
 * null si la journée commence avant le run : la couverture ne la décrit pas entièrement.
 */
export function echeancesDuJour(c: Couverture, jour: string): string[] | null {
  const debut = Date.parse(`${jour}T00:00:00Z`);
  const run = Date.parse(c.run);
  if (debut < run) return null;
  if (c.cumulH === null) return [iso(debut), iso(debut + 24 * HEURE_MS)];
  const pas = c.cumulH * HEURE_MS;
  const echeances: string[] = [];
  for (let t = debut + pas; t <= debut + 24 * HEURE_MS; t += pas) echeances.push(iso(t));
  return echeances;
}

/**
 * Pluie de la journée (mm) à partir des valeurs lues aux échéances de echeancesDuJour.
 * null si une valeur manque (jamais de valeur supposée). Une valeur négative due aux arrondis est ramenée à 0.
 */
export function pluieDuJour(c: Couverture, echeances: string[], valeurs: Map<string, number | null>): number | null {
  if (c.cumulH === null) {
    const [debut, fin] = echeances;
    const a = debut === c.run ? 0 : valeurs.get(debut);
    const b = valeurs.get(fin);
    if (a === null || a === undefined || b === null || b === undefined) return null;
    return Math.max(0, b - a);
  }
  let total = 0;
  for (const e of echeances) {
    const v = valeurs.get(e);
    if (v === null || v === undefined) return null;
    total += v;
  }
  return Math.max(0, total);
}

/** Pluie en mm à 0,1 mm près, comme les relevés de pluviomètre (« 6,3 »). */
export function mmPluie(v: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(v);
}

/** Heure du run ARPEGE en heure de Paris, pour la source affichée : "2026-12-17T00:00:00Z" → "17/12 à 1 h". */
export function runHeureParis(runIso: string): string {
  const d = new Date(runIso);
  if (Number.isNaN(d.getTime())) return runIso;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "numeric", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month} à ${Number(p.hour)} h`;
}

/** Runs utilisés, en heure de Paris : « 17/12 à 1 h », « 17/12 à 1 h et 13 h », « 16/12 à 19 h et 17/12 à 1 h ». */
export function runsHeureParis(runs: string[]): string {
  const parJour = new Map<string, string[]>();
  for (const r of runs) {
    const [jour, heure] = runHeureParis(r).split(" à ");
    parJour.set(jour, [...(parJour.get(jour) ?? []), heure]);
  }
  return [...parJour.entries()].map(([jour, heures]) => `${jour} à ${heures.join(" et ")}`).join(" et ");
}
