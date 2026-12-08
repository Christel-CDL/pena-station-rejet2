// Planning des passages SOLREM (maquette Passages.dc.html) : règles pures, testées.
import { PASSAGES_FIELDS as F } from "@/lib/airtable/constants";
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";

export const CRENEAUX = ["Matin", "Après-midi", "Journée"] as const;
export const MOTIFS = ["Pluie · mesures in situ", "Prélèvement laboratoire", "Entretien / intervention", "Point sur site"] as const;
export const STATUTS = ["Prévu", "Réalisé", "Non réalisé", "Annulé"] as const;
export type Creneau = (typeof CRENEAUX)[number];
export type Motif = (typeof MOTIFS)[number];
export type Statut = (typeof STATUTS)[number];

/** Heure limite de saisie : un passage prévu sans saisie devient « Non réalisé » à 18 h (heure de Paris). */
export const HEURE_LIMITE = 18;

export type Passage = {
  id: string;
  date: string; // AAAA-MM-JJ
  creneau: Creneau | "";
  intervenantIds: string[];
  motif: Motif | "";
  statut: Statut;
  imprevu: boolean;
  releveIds: string[];
  observations: string;
};

const texte = (v: unknown) => (typeof v === "string" ? v : "");
const liens = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const parmi = <T extends string>(liste: readonly T[], v: string): T | "" => ((liste as readonly string[]).includes(v) ? (v as T) : "");

export function versPassage(id: string, c: Record<string, unknown>): Passage | null {
  const date = texte(c[F.DATE]);
  if (!date) return null;
  return {
    id,
    date,
    creneau: parmi(CRENEAUX, texte(c[F.CRENEAU])),
    intervenantIds: liens(c[F.INTERVENANT]),
    motif: parmi(MOTIFS, texte(c[F.MOTIF])),
    statut: parmi(STATUTS, texte(c[F.STATUT])) || "Prévu",
    imprevu: c[F.IMPREVU] === true,
    releveIds: liens(c[F.RELEVE]),
    observations: texte(c[F.OBSERVATIONS]),
  };
}

/** Date (AAAA-MM-JJ) et heure à Paris, quel que soit le fuseau du serveur. */
export function maintenantParis(d: Date = new Date()): { date: string; heure: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
}

/**
 * Statut à afficher. Un passage « Prévu » dont l'heure limite est passée sans saisie est montré
 * « Non réalisé » même si Airtable n'a pas encore été mis à jour (l'alerte automatique viendra ensuite).
 */
export function statutAffiche(p: Passage, maintenant: { date: string; heure: number }): Statut {
  if (p.statut !== "Prévu") return p.statut;
  if (p.releveIds.length > 0) return "Réalisé"; // une saisie terrain est rattachée : le passage a eu lieu
  if (p.date < maintenant.date) return "Non réalisé";
  if (p.date === maintenant.date && maintenant.heure >= HEURE_LIMITE) return "Non réalisé";
  return "Prévu";
}

/** Prochain passage prévu, aujourd'hui compris (avant l'heure limite). */
export function prochainPassage(passages: Passage[], maintenant: { date: string; heure: number }): Passage | null {
  return (
    passages
      .filter((p) => statutAffiche(p, maintenant) === "Prévu")
      .sort((a, b) => a.date.localeCompare(b.date) || CRENEAUX.indexOf(a.creneau as Creneau) - CRENEAUX.indexOf(b.creneau as Creneau))[0] ?? null
  );
}

/** Intervenants possibles : comptes actifs SOLREM (prestataire) et administratrice. */
export function intervenantsPossibles(utilisateurs: Utilisateur[]): Utilisateur[] {
  return utilisateurs.filter((u) => u.actif && (u.role === "prestataire" || u.role === "admin")).sort((a, b) => a.nom.localeCompare(b.nom));
}

/** Compte du personnel PENA (rôle « prestataire », organisation PENA Métaux). */
export function estPena(u: Pick<Utilisateur, "organisation">): boolean {
  return u.organisation.toLowerCase().includes("pena");
}

/** Organisation en abrégé pour le planning : « SOLREM », « PENA », « CDL ». */
export function organisationCourte(organisation: string): string {
  const o = organisation.toLowerCase();
  if (o.includes("solrem")) return "SOLREM";
  if (o.includes("pena")) return "PENA";
  if (o.includes("cdl")) return "CDL";
  return organisation.trim();
}

/**
 * Intervenants qu'un planificateur peut choisir : tous pour l'administratrice et SOLREM ;
 * le pilotage PENA ne planifie que pour le personnel PENA (décision de C. Lacome, 08/12/2026).
 */
export function intervenantsPour(role: string, utilisateurs: Utilisateur[]): Utilisateur[] {
  const possibles = intervenantsPossibles(utilisateurs);
  return role === "pilotage" ? possibles.filter((u) => u.role === "prestataire" && estPena(u)) : possibles;
}

/** Annulation : le pilotage n'annule que les passages dont tous les intervenants sont du personnel PENA. */
export function peutAnnuler(role: string, passage: Pick<Passage, "intervenantIds">, utilisateurs: Utilisateur[]): boolean {
  if (role !== "pilotage") return true;
  const autorises = new Set(intervenantsPour(role, utilisateurs).map((u) => u.id));
  return passage.intervenantIds.length > 0 && passage.intervenantIds.every((id) => autorises.has(id));
}

export type Planification = { date: string; creneau: Creneau; motif: Motif; intervenantId: string; observations: string };

/**
 * Contrôle d'une demande de planification. Tout vient du formulaire, donc rien n'est supposé :
 * date réelle, pas dans le passé, au plus un an à l'avance, valeurs dans les listes, intervenant autorisé.
 */
export function validerPlanification(
  saisie: Record<string, string>,
  intervenantsAutorises: string[],
  aujourdhui: string,
): { ok: true; valeur: Planification } | { ok: false; erreur: string } {
  const date = (saisie.date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    return { ok: false, erreur: "Date invalide." };
  }
  if (date < aujourdhui) return { ok: false, erreur: "La date est passée. Un passage déjà fait se saisit comme passage imprévu." };
  const limite = new Date(`${aujourdhui}T00:00:00Z`);
  limite.setUTCFullYear(limite.getUTCFullYear() + 1);
  if (date > limite.toISOString().slice(0, 10)) return { ok: false, erreur: "Date au-delà d'un an." };
  const creneau = parmi(CRENEAUX, saisie.creneau ?? "");
  if (!creneau) return { ok: false, erreur: "Choisissez un créneau." };
  const motif = parmi(MOTIFS, saisie.motif ?? "");
  if (!motif) return { ok: false, erreur: "Choisissez un motif." };
  const intervenantId = saisie.intervenant ?? "";
  if (!intervenantsAutorises.includes(intervenantId)) return { ok: false, erreur: "Choisissez un intervenant de la liste." };
  const observations = (saisie.observations ?? "").trim().slice(0, 1000);
  return { ok: true, valeur: { date, creneau, motif, intervenantId, observations } };
}

/** Libellé lisible stocké dans le champ principal : « 10/12 matin · Pluie · mesures in situ ». */
export function libellePassage(p: { date: string; creneau: string; motif: string }): string {
  const [, m, j] = p.date.split("-");
  return `${j}/${m} ${p.creneau.toLowerCase()} · ${p.motif}`;
}

export type JourCalendrier = { date: string; jour: number; dansLeMois: boolean };

/** Grille du mois (semaines du lundi au dimanche), pour l'affichage calendrier. */
export function grilleMois(annee: number, mois: number): JourCalendrier[][] {
  const premier = new Date(Date.UTC(annee, mois - 1, 1));
  const decalage = (premier.getUTCDay() + 6) % 7; // lundi = 0
  const debut = new Date(Date.UTC(annee, mois - 1, 1 - decalage));
  const semaines: JourCalendrier[][] = [];
  const courant = new Date(debut);
  do {
    const semaine: JourCalendrier[] = [];
    for (let i = 0; i < 7; i++) {
      semaine.push({ date: courant.toISOString().slice(0, 10), jour: courant.getUTCDate(), dansLeMois: courant.getUTCMonth() === mois - 1 });
      courant.setUTCDate(courant.getUTCDate() + 1);
    }
    semaines.push(semaine);
  } while (courant.getUTCMonth() === mois - 1);
  return semaines;
}

/** "2026-12" → { annee, mois } ; valeur absente ou invalide → mois de référence. */
export function moisDepuisParametre(valeur: string | undefined, reference: string): { annee: number; mois: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(valeur ?? "");
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return { annee: Number(m[1]), mois: Number(m[2]) };
  return { annee: Number(reference.slice(0, 4)), mois: Number(reference.slice(5, 7)) };
}

export function moisVoisin(annee: number, mois: number, delta: number): string {
  const d = new Date(Date.UTC(annee, mois - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
