// Carnet de maintenance des équipements (onglet « Maintenance ») : règles pures, testées, sans accès réseau.
// Demande SOLREM du 15/12/2026 ; décisions de C. Lacome du 16/12/2026 :
// - les organes (sondes, pompes, électrovannes, compartiments du décanteur…) sont des lignes de ÉQUIPEMENTS
//   de niveau « Organe » ou « Ouvrage », rattachées à un ensemble ; repère et localisation viennent du PID SOLREM ;
// - une intervention par ligne de MAINTENANCES ; localisation reprise de l'équipement, jamais saisie ;
// - nom de l'opérateur conservé, jamais montré aux comptes en lecture (ni au bilan, ni au suivi PENA) ;
// - contre-lavages et nettoyages courants : carnet seul, pas de ligne au journal ;
// - aucune échéance inventée : sans périodicité donnée par SOLREM, « périodicité à renseigner ».
import { EQUIPEMENTS_FIELDS as E, MAINTENANCES_FIELDS as M } from "@/lib/airtable/constants";
import { decalerJours } from "@/lib/saisie-regles";

type Champs = Record<string, unknown>;
const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const choix = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "");
const liens = (v: unknown) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x && typeof x === "object" && "id" in x ? String((x as { id: unknown }).id) : "")).filter(Boolean) : []);

export const NATURES = [
  "Étalonnage",
  "Vérification",
  "Nettoyage",
  "Contre-lavage",
  "Maintenance préventive",
  "Maintenance corrective",
  "Remplacement de pièce",
  "Changement de média",
  "Vidange / curage",
  "Pose ou mise en service",
  "Mise hors service",
] as const;
export type Nature = (typeof NATURES)[number];

export const RESULTATS = ["Conforme", "Non conforme", "Sans objet"] as const;
export type Resultat = (typeof RESULTATS)[number];

export const ORGANISMES = ["SOLREM", "PENA Métaux", "Prestataire de vidange", "Autre"] as const;
export type Organisme = (typeof ORGANISMES)[number];

/** Ensembles du bordereau du contrat : proposés au carnet en attendant le PID de SOLREM (décision du 17/12/2026). */
export const NIVEAU_ENSEMBLE = "Ensemble du contrat";
/** Niveaux de ÉQUIPEMENTS que l'on peut choisir dans le carnet. */
export const NIVEAUX_CARNET = ["Organe", "Ouvrage", NIVEAU_ENSEMBLE] as const;

/** Équipement proposé au carnet (organe ou ouvrage). */
export type Organe = {
  id: string;
  nom: string;
  repere: string;
  niveau: string;
  localisation: string;
  responsable: string;
  periodiciteJours: number | null;
  actif: boolean;
  ensembles: string[];
};

/** Lit une ligne de ÉQUIPEMENTS ; null si son niveau n'est pas proposé au carnet (ou s'il est vide). */
export function versOrgane(id: string, c: Champs): Organe | null {
  const nom = t(c[E.NOM]);
  const niveau = choix(c[E.NIVEAU]);
  if (!nom || !(NIVEAUX_CARNET as readonly string[]).includes(niveau)) return null;
  const p = n(c[E.PERIODICITE_JOURS]);
  return {
    id,
    nom,
    repere: t(c[E.REPERE]),
    niveau,
    localisation: t(c[E.LOCALISATION]),
    responsable: choix(c[E.RESPONSABLE]),
    periodiciteJours: p !== null && p > 0 ? Math.round(p) : null,
    actif: c[E.ACTIF] === true,
    ensembles: liens(c[E.ENSEMBLE]),
  };
}

/** Nom affiché d'un équipement : « repère – nom », ou le nom seul sans repère. */
export function nomOrgane(o: Pick<Organe, "repere" | "nom">): string {
  return o.repere && o.repere !== o.nom ? `${o.repere} – ${o.nom}` : o.nom;
}

/** Organes actifs, triés par repère puis nom : ce sont les seuls proposés à la saisie. */
export function organesSaisissables(organes: Organe[]): Organe[] {
  return organes.filter((o) => o.actif).sort((a, b) => (a.repere || a.nom).localeCompare(b.repere || b.nom, "fr", { numeric: true }));
}

/**
 * L'onglet Maintenance apparaît dès qu'un équipement actif est proposé au carnet. Depuis le 17/12/2026
 * (décision de C. Lacome), les ensembles du bordereau du contrat le sont, sans attendre le PID de SOLREM :
 * les organes, avec repère et localisation du PID, viendront les affiner.
 */
export function carnetOuvert(organes: Organe[]): boolean {
  return organes.some((o) => o.actif);
}

export type PieceJointe = { nom: string; url: string };

export type Intervention = {
  id: string;
  date: string;
  heure: string;
  equipements: string[];
  localisation: string;
  nature: string;
  resultat: string;
  valeurs: string;
  observations: string;
  organisme: string;
  operateur: string;
  pieces: PieceJointe[];
  origine: string;
};

/** Lit une ligne de MAINTENANCES ; null si elle est sans date ou supprimée (« Supprimé le » rempli). */
export function versIntervention(id: string, c: Champs): Intervention | null {
  const date = t(c[M.DATE]);
  if (!date || t(c[M.SUPPRIME_LE])) return null;
  const loc = c[M.LOCALISATION];
  const pieces = Array.isArray(c[M.PIECES])
    ? (c[M.PIECES] as unknown[])
        .map((p) => (p && typeof p === "object" ? { nom: t((p as { filename?: unknown }).filename), url: t((p as { url?: unknown }).url) } : null))
        .filter((p): p is PieceJointe => p !== null && p.url !== "")
    : [];
  return {
    id,
    date,
    heure: t(c[M.HEURE]),
    equipements: liens(c[M.EQUIPEMENT]),
    localisation: Array.isArray(loc) ? loc.map(t).filter(Boolean).join(", ") : t(loc),
    nature: choix(c[M.NATURE]),
    resultat: choix(c[M.RESULTAT]),
    valeurs: t(c[M.VALEURS]),
    observations: t(c[M.OBSERVATIONS]),
    organisme: choix(c[M.ORGANISME]),
    operateur: t(c[M.OPERATEUR]),
    pieces,
    origine: choix(c[M.ORIGINE]),
  };
}

/** Le nom de l'opérateur n'est jamais montré aux comptes en lecture (décision du 16/12/2026). */
export function voitOperateur(role: string): boolean {
  return role === "admin" || role === "pilotage" || role === "prestataire";
}

/** Carnet chronologique : le plus récent d'abord (date, puis heure). */
export function trierCarnet(liste: Intervention[]): Intervention[] {
  return [...liste].sort((a, b) => b.date.localeCompare(a.date) || b.heure.localeCompare(a.heure));
}

/** Interventions d'un équipement, ou toutes si aucun n'est choisi. */
export function filtrerParEquipement(liste: Intervention[], equipementId: string): Intervention[] {
  return equipementId ? liste.filter((i) => i.equipements.includes(equipementId)) : liste;
}

/** Date du dernier étalonnage conforme d'un équipement, ou null. */
export function dernierEtalonnage(liste: Intervention[], equipementId: string): string | null {
  const dates = liste.filter((i) => i.equipements.includes(equipementId) && i.nature === "Étalonnage" && i.resultat === "Conforme").map((i) => i.date);
  return dates.length ? dates.sort().at(-1)! : null;
}

/** Date de la dernière intervention, toutes natures confondues, ou null. */
export function derniereIntervention(liste: Intervention[], equipementId: string): string | null {
  const dates = liste.filter((i) => i.equipements.includes(equipementId)).map((i) => i.date);
  return dates.length ? dates.sort().at(-1)! : null;
}

export type Echeance =
  | { etat: "sans-periodicite" }
  | { etat: "jamais"; periodiciteJours: number }
  | { etat: "a-jour" | "depassee"; prochaine: string; periodiciteJours: number };

/**
 * Prochaine échéance d'étalonnage ou d'entretien : dernière intervention de référence + périodicité donnée par SOLREM.
 * Sans périodicité, aucune échéance n'est calculée. La référence est le dernier étalonnage conforme s'il existe,
 * sinon la dernière intervention (organes sans étalonnage : filtres, pompes…).
 */
export function echeance(organe: Pick<Organe, "id" | "periodiciteJours">, liste: Intervention[], aujourdhui: string): Echeance {
  if (organe.periodiciteJours === null) return { etat: "sans-periodicite" };
  const reference = dernierEtalonnage(liste, organe.id) ?? derniereIntervention(liste, organe.id);
  if (!reference) return { etat: "jamais", periodiciteJours: organe.periodiciteJours };
  const prochaine = decalerJours(reference, organe.periodiciteJours);
  return { etat: prochaine < aujourdhui ? "depassee" : "a-jour", prochaine, periodiciteJours: organe.periodiciteJours };
}

/** Libellé de l'enregistrement Airtable : « AAAA-MM-JJ repère nature ». */
export function libelleIntervention(date: string, organe: Pick<Organe, "repere" | "nom">, nature: string): string {
  return `${date} ${organe.repere || organe.nom} ${nature}`;
}

/** Organisme proposé par défaut selon l'organisation du compte. */
export function organismeParDefaut(organisation: string): Organisme | "" {
  const o = organisation.trim().toUpperCase();
  if (o.startsWith("SOLREM")) return "SOLREM";
  if (o.startsWith("PENA")) return "PENA Métaux";
  return "";
}

export type NouvelleIntervention = {
  date: string;
  heure: string;
  equipement: Organe;
  nature: Nature;
  resultat: Resultat;
  valeurs: string;
  observations: string;
  organisme: Organisme;
  operateur: string;
};

const dateValide = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** Contrôle du formulaire d'ajout. Seuls les organes actifs sont acceptés. */
export function validerIntervention(
  brut: Record<string, string>,
  aujourdhui: string,
  organes: Organe[],
): { ok: true; valeur: NouvelleIntervention } | { ok: false; erreur: string } {
  const date = (brut.date ?? "").trim();
  if (!dateValide(date)) return { ok: false, erreur: "Date invalide." };
  if (date > aujourdhui) return { ok: false, erreur: "Une intervention se date au jour où elle a eu lieu, pas dans le futur." };
  const heure = (brut.heure ?? "").trim();
  if (heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) return { ok: false, erreur: "Heure invalide (format HH:MM)." };
  const equipement = organes.find((o) => o.id === (brut.equipement ?? "") && o.actif);
  if (!equipement) return { ok: false, erreur: "Choisissez un équipement dans la liste." };
  const nature = (NATURES as readonly string[]).includes(brut.nature ?? "") ? (brut.nature as Nature) : null;
  if (!nature) return { ok: false, erreur: "Choisissez la nature de l'intervention." };
  const resultat = (RESULTATS as readonly string[]).includes(brut.resultat ?? "") ? (brut.resultat as Resultat) : null;
  if (!resultat) return { ok: false, erreur: "Indiquez le résultat (conforme, non conforme ou sans objet)." };
  const organisme = (ORGANISMES as readonly string[]).includes(brut.organisme ?? "") ? (brut.organisme as Organisme) : null;
  if (!organisme) return { ok: false, erreur: "Choisissez l'organisme intervenant." };
  const operateur = (brut.operateur ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (!operateur) return { ok: false, erreur: "Indiquez le nom de l'opérateur." };
  const observations = (brut.observations ?? "").trim().slice(0, 4000);
  if (resultat === "Non conforme" && !observations) return { ok: false, erreur: "Résultat non conforme : décrivez le constat dans les observations." };
  return {
    ok: true,
    valeur: {
      date,
      heure,
      equipement,
      nature,
      resultat,
      valeurs: (brut.valeurs ?? "").trim().replace(/\s+/g, " ").slice(0, 200),
      observations,
      organisme,
      operateur,
    },
  };
}

// Pièces jointes : photo, certificat d'étalonnage, rapport d'intervention (5 Mo par fichier, limite Airtable).
export const TAILLE_MAX_PIECE = 5 * 1024 * 1024;
export const NOMBRE_MAX_PIECES = 3;

/** Type MIME reconnu à la signature du fichier (PDF, JPEG, PNG), ou null. L'extension seule ne suffit pas. */
export function typePiece(nom: string, debut: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | null {
  const b = (i: number) => debut[i] ?? -1;
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46 && /\.pdf$/i.test(nom)) return "application/pdf";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff && /\.jpe?g$/i.test(nom)) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 && /\.png$/i.test(nom)) return "image/png";
  return null;
}

/** Contrôle d'une pièce jointe ; null si elle est acceptée, sinon le message d'erreur. */
export function controlerPiece(nom: string, taille: number, debut: Uint8Array): string | null {
  if (taille === 0) return `« ${nom} » est vide.`;
  if (taille > TAILLE_MAX_PIECE) return `« ${nom} » dépasse 5 Mo.`;
  if (!typePiece(nom, debut)) return `« ${nom} » n'est ni un PDF, ni une photo JPEG ou PNG.`;
  return null;
}


/** Équipement présélectionné dans le formulaire : celui du filtre s'il est saisissable, sinon aucun. */
export function organeParDefaut(saisissables: Organe[], filtre: string): string {
  return saisissables.some((o) => o.id === filtre) ? filtre : "";
}
