// Onglet Contrat (maquettes/Contrat.dc.html ; décisions du 09/12/2026). Module pur, testé (contrat.test.ts).
// Circuit d'une situation mensuelle : dépôt par SOLREM → avis de l'administratrice → décision finale
// du pilotage PENA (payeur). Motif obligatoire pour un avis ou une décision avec réserve ou négatif ;
// chaque étape est ajoutée à l'historique, jamais réécrit.
import { ENGAGEMENTS_FIELDS as E, PLANNING_FIELDS as J, POSTES_FIELDS as P, SITUATIONS_FIELDS as S } from "@/lib/airtable/constants";

type Champs = Record<string, unknown>;
const texte = (v: unknown): string =>
  typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "";
const nombreOuNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type Poste = {
  id: string;
  poste: string;
  libelle: string;
  chapitre: string;
  montant: number | null;
  pourMemoire: boolean;
  facture: number;
};

export function versPoste(id: string, c: Champs): Poste | null {
  const poste = texte(c[P.POSTE]);
  if (!poste) return null;
  return {
    id,
    poste,
    libelle: texte(c[P.LIBELLE]),
    chapitre: texte(c[P.CHAPITRE]),
    montant: nombreOuNull(c[P.MONTANT]),
    pourMemoire: c[P.POUR_MEMOIRE] === true,
    facture: nombreOuNull(c[P.CUMUL_FACTURE]) ?? 0,
  };
}

export const AVIS = ["Favorable", "Favorable avec réserve", "Défavorable"] as const;
export type Avis = (typeof AVIS)[number];
export const DECISIONS = ["Validé", "Validé avec réserve", "Refusé"] as const;
export type Decision = (typeof DECISIONS)[number];
export const A_EXAMINER = "À examiner";

export type Situation = {
  id: string;
  nom: string;
  date: string;
  montantHT: number | null;
  bonAPayer: string; // « À examiner » ou une décision
  avis: Avis | null;
  commentaireAvis: string;
  avisLe: string;
  decisionLe: string;
  motifDecision: string;
  deposeeLe: string;
  pdf: { url: string; nom: string } | null;
  historique: string;
};

function premierFichier(v: unknown): { url: string; nom: string } | null {
  if (!Array.isArray(v)) return null;
  const a = v.find((x) => x && typeof x === "object" && typeof (x as { url?: unknown }).url === "string") as { url: string; filename?: unknown } | undefined;
  return a ? { url: a.url, nom: typeof a.filename === "string" ? a.filename : "situation.pdf" } : null;
}

export function versSituation(id: string, c: Champs): Situation | null {
  const nom = texte(c[S.NOM]);
  if (!nom) return null;
  const avis = texte(c[S.AVIS_CDL]);
  return {
    id,
    nom,
    date: texte(c[S.DATE]),
    montantHT: nombreOuNull(c[S.MONTANT_HT]),
    bonAPayer: texte(c[S.BON_A_PAYER]) || A_EXAMINER,
    avis: (AVIS as readonly string[]).includes(avis) ? (avis as Avis) : null,
    commentaireAvis: texte(c[S.OBSERVATIONS_CDL]),
    avisLe: texte(c[S.AVIS_LE]),
    decisionLe: texte(c[S.DECISION_LE]),
    motifDecision: texte(c[S.MOTIF_DECISION]),
    deposeeLe: texte(c[S.DEPOSEE_LE]),
    pdf: premierFichier(c[S.PDF]),
    historique: texte(c[S.HISTORIQUE]),
  };
}

export type Jalon = {
  id: string;
  jalon: string;
  debutPrevu: string;
  finPrevue: string;
  debutRecale: string;
  finRecalee: string;
  debutReel: string;
  finReelle: string;
  cause: string;
  statut: string;
};

export function versJalon(id: string, c: Champs): Jalon | null {
  const jalon = texte(c[J.JALON]);
  if (!jalon) return null;
  return {
    id,
    jalon,
    debutPrevu: texte(c[J.DEBUT_PREVU]),
    finPrevue: texte(c[J.FIN_PREVUE]),
    debutRecale: texte(c[J.DEBUT_RECALE]),
    finRecalee: texte(c[J.FIN_RECALEE]),
    debutReel: texte(c[J.DEBUT_REEL]),
    finReelle: texte(c[J.FIN_REELLE]),
    cause: texte(c[J.CAUSE]),
    statut: texte(c[J.STATUT]),
  };
}

export type Engagement = { id: string; nom: string; type: string; prevu: string; realise: string; statut: string; dateConstat: string };

export function versEngagement(id: string, c: Champs): Engagement | null {
  const nom = texte(c[E.NOM]);
  if (!nom) return null;
  return {
    id,
    nom,
    type: texte(c[E.TYPE]),
    prevu: texte(c[E.PREVU]),
    realise: texte(c[E.REALISE]),
    statut: texte(c[E.STATUT]),
    dateConstat: texte(c[E.DATE_CONSTAT]),
  };
}

/** Postes triés dans l'ordre du bordereau (1.1, 1.2 … 2.10). */
export function trierPostes(ps: Poste[]): Poste[] {
  const cle = (p: string) => p.split(".").map((x) => Number.parseInt(x, 10) || 0);
  return [...ps].sort((a, b) => {
    const x = cle(a.poste);
    const y = cle(b.poste);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
    return 0;
  });
}

export type Synthese = { commande: number; facture: number; reste: number; partFacturee: number | null; situationsPayables: number; enCours: number };

/** Facturé = situations dont le bon à payer est accordé (avec ou sans réserve) ; postes pour mémoire exclus. */
export function synthese(postes: Poste[], situations: Situation[]): Synthese {
  const commande = postes.filter((p) => !p.pourMemoire).reduce((s, p) => s + (p.montant ?? 0), 0);
  const payables = situations.filter((s) => s.bonAPayer === "Validé" || s.bonAPayer === "Validé avec réserve");
  const facture = payables.reduce((s, x) => s + (x.montantHT ?? 0), 0);
  return {
    commande,
    facture,
    reste: commande - facture,
    partFacturee: commande > 0 ? (facture / commande) * 100 : null,
    situationsPayables: payables.length,
    enCours: situations.filter((s) => s.bonAPayer === A_EXAMINER).length,
  };
}

export type Etape = "avis_attendu" | "decision_attendue" | "decidee";

export function etape(s: Situation): Etape {
  if (s.bonAPayer !== A_EXAMINER) return "decidee";
  return s.avis ? "decision_attendue" : "avis_attendu";
}

export const LIBELLES_ETAPE: Record<Etape, string> = {
  avis_attendu: "Avis de l'administratrice attendu",
  decision_attendue: "Décision du pilotage PENA attendue",
  decidee: "Décidée",
};

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function nomSituation(numero: number, dateIso: string): string {
  const [a, m] = dateIso.split("-").map(Number);
  return `Situation n° ${numero} - ${MOIS[m - 1]} ${a}`;
}

const numeroDe = (nom: string): number | null => {
  const m = /n°\s*(\d+)/i.exec(nom);
  return m ? Number(m[1]) : null;
};

/** Numéro proposé pour la prochaine situation. */
export function prochainNumero(situations: Situation[]): number {
  return Math.max(0, ...situations.map((s) => numeroDe(s.nom) ?? 0)) + 1;
}

export type DepotSituation = { numero: number; date: string; montantHT: number; observations: string };

/** Lit un montant en euros saisi à la française (« 10 914,00 », « 10914 »). NaN si illisible. */
export function lireMontant(brut: string): number {
  const t = brut.replace(/[\s  €]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN;
  return Number(t);
}

export function controlerDepot(
  brut: { numero: string; date: string; montantHT: string; observations: string },
  situations: Situation[],
  aujourdhui: string,
): { ok: true; valeur: DepotSituation } | { ok: false; erreurs: string[] } {
  const erreurs: string[] = [];
  const numero = Number.parseInt(brut.numero, 10);
  if (!Number.isInteger(numero) || numero < 1 || String(numero) !== brut.numero.trim()) erreurs.push("Numéro de situation illisible.");
  else if (situations.some((s) => numeroDe(s.nom) === numero)) erreurs.push(`La situation n° ${numero} existe déjà : dépôt refusé pour éviter un doublon.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(brut.date)) erreurs.push("Date de la situation manquante.");
  else if (brut.date > aujourdhui) erreurs.push("La date de la situation ne peut pas être dans le futur.");
  const montantHT = lireMontant(brut.montantHT);
  if (Number.isNaN(montantHT) || montantHT <= 0) erreurs.push("Montant HT illisible (exemple : 10 914,00).");
  if (brut.observations.length > 2000) erreurs.push("Observations trop longues (2 000 caractères au plus).");
  if (erreurs.length > 0) return { ok: false, erreurs };
  return { ok: true, valeur: { numero, date: brut.date, montantHT, observations: brut.observations.trim() } };
}

export function controlerAvis(s: Situation, avis: string, commentaire: string): { ok: true; avis: Avis } | { ok: false; erreur: string } {
  if (etape(s) !== "avis_attendu") return { ok: false, erreur: "L'avis a déjà été donné ou la situation est décidée : il ne se modifie pas." };
  if (!(AVIS as readonly string[]).includes(avis)) return { ok: false, erreur: "Choisissez un avis." };
  if (avis !== "Favorable" && commentaire.trim().length < 5) return { ok: false, erreur: "Motivez un avis réservé ou défavorable." };
  return { ok: true, avis: avis as Avis };
}

export function controlerDecision(s: Situation, decision: string, motif: string): { ok: true; decision: Decision } | { ok: false; erreur: string } {
  const e = etape(s);
  if (e === "avis_attendu") return { ok: false, erreur: "L'avis de l'administratrice est attendu avant la décision." };
  if (e === "decidee") return { ok: false, erreur: "La situation est déjà décidée : la décision ne se modifie pas." };
  if (!(DECISIONS as readonly string[]).includes(decision)) return { ok: false, erreur: "Choisissez une décision." };
  if (decision !== "Validé" && motif.trim().length < 5) return { ok: false, erreur: "Le motif est obligatoire pour une validation avec réserve ou un refus." };
  return { ok: true, decision: decision as Decision };
}

/** Ligne d'historique datée et signée, ajoutée à la fin (jamais réécrite). */
export function ajouterHistorique(historique: string, date: string, auteur: string, texteLigne: string): string {
  const [a, m, j] = date.split("-");
  const ligne = `${j}/${m}/${a} · ${auteur} · ${texteLigne.replace(/\s+/g, " ").trim()}`;
  return historique.trim() ? `${historique.trim()}\n${ligne}` : ligne;
}
