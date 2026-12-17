// Saisie terrain SOLREM (maquette Saisie.dc.html) : règles pures, testées.
// Tout vient du formulaire : rien n'est supposé, chaque valeur est bornée et contrôlée côté serveur.
import { MOTIFS, type Motif, type Passage } from "@/lib/passages-regles";

export const ETATS_REJET = ["Rejet ouvert", "Recirculation", "Pas de rejet"] as const;
export type EtatRejet = (typeof ETATS_REJET)[number];

/** Retard de saisie admis (jours) : un passage oublié peut être saisi le lendemain, pas un mois après. */
export const RETARD_MAX_JOURS = 7;

/** Plage réglementaire du pH (AP du 23/01/2023) : contrôle immédiat sur le terrain. */
export const PH_MIN = 5.5;
export const PH_MAX = 8.5;

type Borne = { libelle: string; min: number; max: number };

/** Mesures numériques du formulaire, avec des bornes physiques larges (refus des fautes de frappe, pas des valeurs rares). */
export const MESURES = {
  phEntree: { libelle: "pH entrée", min: 0, max: 14 },
  phSortie: { libelle: "pH sortie", min: 0, max: 14 },
  tempEntree: { libelle: "Température entrée", min: -5, max: 45 },
  tempSortie: { libelle: "Température sortie", min: -5, max: 45 },
  condEntree: { libelle: "Conductivité entrée", min: 0, max: 200000 },
  condSortie: { libelle: "Conductivité sortie", min: 0, max: 200000 },
  turbEntree: { libelle: "Turbidité entrée", min: 0, max: 10000 },
  turbSortie: { libelle: "Turbidité sortie", min: 0, max: 10000 },
  index: { libelle: "Index compteur", min: 0, max: 1e9 },
  debit: { libelle: "Débit instantané", min: 0, max: 200 },
  hauteur: { libelle: "Hauteur d'eau dans le bassin", min: 0, max: 1000 },
  pluie: { libelle: "Pluie au pluviomètre du site", min: 0, max: 500 },
} as const satisfies Record<string, Borne>;
export type CleMesure = keyof typeof MESURES;
export const CLES_MESURES = Object.keys(MESURES) as CleMesure[];

/**
 * Voyants du coffret d'alarme Labkotec idSET-34 du décanteur lamellaire (rapport de constats CS26-016 des 09 et
 * 10/12/2026, décision du 10/12/2026) : vert = pas d'alarme, rouge = niveau haut atteint, entretien à faire.
 * Il n'existe pas de seuil de vidange chiffré. « Non relevé » est un choix explicite (fiche papier incomplète) : vide dans Airtable.
 */
export const ETATS_VOYANT = ["Vert", "Rouge"] as const;
export type EtatVoyant = (typeof ETATS_VOYANT)[number];
export const NON_RELEVE = "Non relevé";
export const VOYANTS = {
  voyantBoues: { libelle: "Voyant boues du décanteur lamellaire" },
  voyantHc: { libelle: "Voyant hydrocarbures du séparateur" },
} as const;
export type CleVoyant = keyof typeof VOYANTS;
export const CLES_VOYANTS = Object.keys(VOYANTS) as CleVoyant[];

/**
 * Compte rendu du passage, obligatoire depuis le 17/12/2026 (demande de Christel Lacome) : ce que l'intervenant
 * a fait et constaté. Repris au relevé (« Compte rendu du passage ») et au journal d'exploitation (type « Passage »).
 */
export const ACTIONS_PASSAGE = [
  "Mesures in situ",
  "Relevé du compteur et du bassin",
  "Lecture du pluviomètre",
  "Prélèvement pour le laboratoire",
  "Réglage du débit",
  "Contre-lavage ou nettoyage (à porter aussi au carnet de maintenance)",
  "Autre",
] as const;
export const COMPTE_RENDU_MIN = 10;
export const COMPTE_RENDU_MAX = 2000;

/** Texte enregistré : actions cochées sur la première ligne, puis le compte rendu de l'intervenant. */
export function texteCompteRendu(actions: string[], compteRendu: string): string {
  return [actions.length ? `Actions : ${actions.join(", ")}.` : "", compteRendu].filter(Boolean).join("\n");
}

export type Saisie = {
  date: string;
  heure: string;
  etat: EtatRejet;
  passageId: string | null; // null = passage imprévu
  motifImprevu: Motif | null;
  mesures: Partial<Record<CleMesure, number>>;
  voyants: Record<CleVoyant, EtatVoyant | null>; // null = non relevé
  echantillons: boolean;
  refEchantillons: string;
  observations: string;
  panne: boolean; // panne ou anomalie d'équipement signalée : événement « Incident » au journal
  actions: string[]; // actions du passage cochées (ACTIONS_PASSAGE)
  compteRendu: string; // ce que l'intervenant a fait et constaté (obligatoire)
  intervenantId: string | null; // saisie pour le compte d'un intervenant (pilotage, fiche papier) ; null = soi-même
};

export type Erreur = { champ: string; message: string };

/** "7,2" ou "7.2" → 7.2 ; vide → null ; texte non numérique → NaN. */
export function lireNombre(texte: string | undefined): number | null {
  const t = (texte ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return Number.NaN;
  return Number(t);
}

function dateValide(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
}

export function decalerJours(date: string, jours: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

/**
 * Passages auxquels une saisie peut être rattachée : encore « Prévu » dans Airtable (même affichés
 * « Non réalisé » après 18 h, une saisie tardive les confirme), sans relevé, dans la fenêtre de retard admise,
 * et dont l'utilisateur est l'intervenant (l'administratrice voit tous les passages).
 */
export function passagesOuverts(passages: Passage[], aujourdhui: string, utilisateurId: string, voitTout: boolean): Passage[] {
  const debut = decalerJours(aujourdhui, -RETARD_MAX_JOURS);
  return passages
    .filter((p) => p.statut === "Prévu" && p.releveIds.length === 0 && p.date >= debut && p.date <= aujourdhui)
    .filter((p) => voitTout || p.intervenantIds.includes(utilisateurId))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Passages que ce compte peut saisir : l'administratrice et le pilotage voient tous les passages ouverts
 * (SOLREM et personnel PENA : relevés remis sur papier, décision du 08/12/2026) ; les autres, leurs propres passages.
 */
export function passagesSaisissables(
  passages: Passage[],
  aujourdhui: string,
  compte: { id: string; role: string },
  voitTout: boolean,
): Passage[] {
  return passagesOuverts(passages, aujourdhui, compte.id, voitTout || compte.role === "pilotage");
}

export type RepereReleve = { date: string; heure: string; index: number | null; etat: string };

/** État du rejet au dernier relevé strictement antérieur (date puis heure) ; null s'il n'y en a pas. */
export function etatPrecedent(releves: RepereReleve[], date: string, heure: string): string | null {
  const avant = releves
    .filter((r) => r.etat && (r.date < date || (r.date === date && r.heure < heure)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure));
  return avant.at(-1)?.etat ?? null;
}

/** Dernier index de compteur connu à la date de la saisie (ou avant), pour le contrôle de cohérence. */
export function indexPrecedent(releves: { date: string; index: number | null }[], date: string): { date: string; index: number } | null {
  let meilleur: { date: string; index: number } | null = null;
  for (const r of releves) {
    if (r.index === null || r.date > date) continue;
    if (!meilleur || r.date > meilleur.date || (r.date === meilleur.date && r.index > meilleur.index)) meilleur = { date: r.date, index: r.index };
  }
  return meilleur;
}

export function validerSaisie(
  brut: Record<string, string>,
  ctx: {
    aujourdhui: string;
    ouverts: Passage[];
    releves: { date: string; index: number | null }[];
    /** Saisie pour le compte d'autrui (pilotage) : intervenants autorisés pour un passage imprévu. */
    pourAutrui?: { intervenantIds: string[] };
  },
): { ok: true; valeur: Saisie } | { ok: false; erreurs: Erreur[] } {
  const erreurs: Erreur[] = [];
  const date = (brut.date ?? "").trim();
  if (!dateValide(date)) erreurs.push({ champ: "date", message: "Date invalide." });
  else if (date > ctx.aujourdhui) erreurs.push({ champ: "date", message: "La date ne peut pas être dans le futur." });
  else if (date < decalerJours(ctx.aujourdhui, -RETARD_MAX_JOURS)) {
    erreurs.push({ champ: "date", message: `Saisie possible jusqu'à ${RETARD_MAX_JOURS} jours en arrière. Au-delà, prévenez l'administratrice.` });
  }

  const heure = (brut.heure ?? "").trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) erreurs.push({ champ: "heure", message: "Heure invalide (format HH:MM)." });

  const etat = (ETATS_REJET as readonly string[]).includes(brut.etat ?? "") ? (brut.etat as EtatRejet) : null;
  if (!etat) erreurs.push({ champ: "etat", message: "Indiquez l'état du rejet." });

  let passageId: string | null = null;
  let motifImprevu: Motif | null = null;
  let intervenantId: string | null = null;
  const choix = (brut.passage ?? "").trim();
  if (choix === "imprevu") {
    motifImprevu = (MOTIFS as readonly string[]).includes(brut.motif ?? "") ? (brut.motif as Motif) : null;
    if (!motifImprevu) erreurs.push({ champ: "motif", message: "Choisissez le motif du passage imprévu." });
    if (ctx.pourAutrui) {
      const id = (brut.intervenant ?? "").trim();
      if (!ctx.pourAutrui.intervenantIds.includes(id)) erreurs.push({ champ: "intervenant", message: "Choisissez la personne qui a fait le passage." });
      else intervenantId = id;
    }
  } else {
    const p = ctx.ouverts.find((x) => x.id === choix);
    if (!p) erreurs.push({ champ: "passage", message: "Choisissez un passage prévu de la liste, ou « passage imprévu »." });
    else if (dateValide(date) && p.date !== date) erreurs.push({ champ: "date", message: "La date doit être celle du passage choisi." });
    else {
      passageId = p.id;
      if (ctx.pourAutrui) intervenantId = p.intervenantIds[0] ?? null;
    }
  }

  const mesures: Partial<Record<CleMesure, number>> = {};
  for (const cle of CLES_MESURES) {
    const v = lireNombre(brut[cle]);
    if (v === null) continue;
    const b = MESURES[cle];
    if (Number.isNaN(v)) erreurs.push({ champ: cle, message: `${b.libelle} : nombre attendu.` });
    else if (v < b.min || v > b.max) erreurs.push({ champ: cle, message: `${b.libelle} : valeur hors plage plausible (${b.min} à ${b.max}).` });
    else mesures[cle] = v;
  }

  // Voyants d'alarme : choix obligatoire (vert, rouge ou « non relevé »), pour que la vérification ne soit pas oubliée.
  const voyants = {} as Record<CleVoyant, EtatVoyant | null>;
  for (const cle of CLES_VOYANTS) {
    const x = (brut[cle] ?? "").trim();
    if ((ETATS_VOYANT as readonly string[]).includes(x)) voyants[cle] = x as EtatVoyant;
    else {
      voyants[cle] = null;
      if (x !== NON_RELEVE) erreurs.push({ champ: cle, message: `${VOYANTS[cle].libelle} : indiquez vert, rouge ou « non relevé ».` });
    }
  }

  if (mesures.index !== undefined && dateValide(date)) {
    const prec = indexPrecedent(ctx.releves, date);
    if (prec && mesures.index < prec.index) {
      erreurs.push({ champ: "index", message: `L'index ne peut pas être inférieur au relevé précédent (${prec.index} m³). Si le compteur a été changé, notez-le en observation et prévenez l'administratrice.` });
    }
  }

  const echantillons = brut.echantillons === "on";
  const refEchantillons = (brut.refEchantillons ?? "").trim().slice(0, 200);
  const observations = (brut.observations ?? "").trim().slice(0, 2000);
  const panne = brut.panne === "on";
  if (panne && !observations) erreurs.push({ champ: "observations", message: "Panne signalée : décrivez-la en observation (équipement, symptôme)." });

  const actions = (brut.actions ?? "").split("|").filter((a) => (ACTIONS_PASSAGE as readonly string[]).includes(a));
  const compteRendu = (brut.compteRendu ?? "").trim().slice(0, COMPTE_RENDU_MAX);
  if (compteRendu.length < COMPTE_RENDU_MIN) {
    erreurs.push({ champ: "compteRendu", message: "Compte rendu du passage : écrivez ce que vous avez fait et constaté (quelques mots au moins)." });
  }
  // Saisie « vide » : plus possible depuis le compte rendu obligatoire (un passage sans mesure reste un passage).

  if (erreurs.length > 0 || !etat) return { ok: false, erreurs };
  return { ok: true, valeur: { date, heure, etat, passageId, motifImprevu, mesures, voyants, echantillons, refEchantillons, observations, panne, actions, compteRendu, intervenantId } };
}

/**
 * Contrôles immédiats à afficher sur le terrain (ils n'empêchent pas l'enregistrement :
 * la mesure est un fait, elle doit être conservée).
 */
export function alertesTerrain(phSortie: number | null | undefined, etat: string): string[] {
  if (phSortie === null || phSortie === undefined || Number.isNaN(phSortie)) return [];
  if (phSortie >= PH_MIN && phSortie <= PH_MAX) return [];
  if (etat === "Rejet ouvert") {
    return ["pH sortie hors de la plage 5,5 – 8,5 avec le rejet ouvert : passer en recirculation et prévenir l'administratrice."];
  }
  if (etat === "Pas de rejet") return ["pH sortie hors de la plage 5,5 – 8,5 : ne pas ouvrir le rejet avant retour dans la plage."];
  return ["pH sortie hors de la plage 5,5 – 8,5 : maintenir la recirculation."];
}

/** Libellé du relevé, repéré par sa date et son heure (même convention que les relevés existants). */
export function libelleReleve(date: string, heure: string): string {
  return `${date} ${heure}`;
}

/** Créneau déduit de l'heure, pour un passage imprévu. */
export function creneauDepuisHeure(heure: string): "Matin" | "Après-midi" {
  return Number(heure.slice(0, 2)) < 13 ? "Matin" : "Après-midi";
}

/** Organisme du relevé (liste fermée Airtable) déduit de l'organisation du compte ; null si inconnu. */
export function organismeDepuis(organisation: string): "SOLREM" | "PENA Métaux" | "CDL Expertises" | null {
  const o = organisation.toLowerCase();
  if (o.includes("solrem")) return "SOLREM";
  if (o.includes("cdl")) return "CDL Expertises";
  if (o.includes("pena")) return "PENA Métaux";
  return null;
}

/** Heure de Paris au format HH:MM. */
export function heureParis(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}
