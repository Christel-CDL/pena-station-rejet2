// Onglet Contrat (maquettes/Contrat.dc.html ; décisions du 09/12/2026). Module pur, testé (contrat.test.ts).
// Circuit d'une situation mensuelle : dépôt par SOLREM → avis de l'administratrice → décision finale
// du pilotage PENA (payeur). Motif obligatoire pour un avis ou une décision avec réserve ou négatif ;
// chaque étape est ajoutée à l'historique, jamais réécrit.
import { ENGAGEMENTS_FIELDS as E, LIGNES_FIELDS as L, PLANNING_FIELDS as J, POSTES_FIELDS as P, SITUATIONS_FIELDS as S } from "@/lib/airtable/constants";

type Champs = Record<string, unknown>;
const texte = (v: unknown): string =>
  typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "";
const nombreOuNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const liens = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x && typeof x === "object" && "id" in x ? String((x as { id: unknown }).id) : "")).filter(Boolean) : [];

export type Poste = {
  id: string;
  poste: string;
  libelle: string;
  chapitre: string;
  montant: number | null;
  pourMemoire: boolean;
  facture: number;
  unite?: string; // « Forfait », « mois », « J »… (bordereau)
  quantite?: number | null;
  prixUnitaire?: number | null;
};

/** Poste au forfait (avancement en %) ou à l'unité (quantité × prix unitaire). */
export function estForfait(p: Pick<Poste, "unite">): boolean {
  return !p.unite || /^forfait/i.test(p.unite.trim()) || p.unite.trim().toLowerCase() === "ft";
}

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
    unite: texte(c[P.UNITE]),
    quantite: nombreOuNull(c[P.QUANTITE]),
    prixUnitaire: nombreOuNull(c[P.PRIX_UNITAIRE]),
  };
}

/** Ligne d'une situation (un poste facturé). Avancement en fraction (0,6 = 60 %) pour un forfait. */
export type LigneSituation = {
  id: string;
  situationId: string;
  posteId: string;
  avancement: number | null;
  quantite: number | null;
  montantHT: number | null;
  observation: string;
};

export function versLigne(id: string, c: Champs): LigneSituation | null {
  const situationId = liens(c[L.SITUATION])[0];
  const posteId = liens(c[L.POSTE])[0];
  if (!situationId || !posteId) return null;
  return {
    id,
    situationId,
    posteId,
    avancement: nombreOuNull(c[L.AVANCEMENT]),
    quantite: nombreOuNull(c[L.QUANTITE]),
    montantHT: nombreOuNull(c[L.MONTANT_HT]),
    observation: texte(c[L.OBSERVATION]),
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
  posteIds?: string[];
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
    posteIds: liens(c[J.POSTES]),
  };
}

export type Engagement = {
  id: string;
  nom: string;
  type: string;
  prevu: string;
  realise: string;
  statut: string;
  dateConstat: string;
  quantitePrevue?: number | null;
  unite?: string;
  posteIds?: string[];
};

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
    quantitePrevue: nombreOuNull(c[E.QUANTITE_PREVUE]),
    unite: texte(c[E.UNITE]),
    posteIds: liens(c[E.POSTES]),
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

// Reporting SOLREM intersituation (décision du 17/12/2026, docs/reporting-solrem.md) : statut de la version en cours.
export const STATUTS_REPORTING = ["Soumis à SOLREM", "Confirmé par SOLREM", "Correction demandée", "Remplacé"] as const;
export type StatutReporting = (typeof STATUTS_REPORTING)[number];

export type Etape = "reporting_a_generer" | "confirmation_solrem" | "correction_demandee" | "avis_attendu" | "decision_attendue" | "decidee";

/**
 * Étape d'une situation. Circuit (décision du 17/12/2026) : dépôt → reporting de la période soumis à SOLREM
 * (confirmation, ou correction puis nouvelle version) → contrôles de cohérence et avis de l'administratrice →
 * décision du pilotage PENA. `reporting` : statut de la dernière version du reporting, null s'il n'y en a pas.
 */
export function etape(s: Situation, reporting: StatutReporting | null = null): Etape {
  if (s.bonAPayer !== A_EXAMINER) return "decidee";
  if (s.avis) return "decision_attendue";
  if (reporting === "Confirmé par SOLREM") return "avis_attendu";
  if (reporting === "Soumis à SOLREM") return "confirmation_solrem";
  if (reporting === "Correction demandée") return "correction_demandee";
  return "reporting_a_generer";
}

export const LIBELLES_ETAPE: Record<Etape, string> = {
  reporting_a_generer: "Reporting de la période à générer (administratrice)",
  confirmation_solrem: "Reporting soumis à SOLREM pour confirmation",
  correction_demandee: "Correction du reporting demandée par SOLREM",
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

export function controlerAvis(s: Situation, reporting: StatutReporting | null, avis: string, commentaire: string): { ok: true; avis: Avis } | { ok: false; erreur: string } {
  const e = etape(s, reporting);
  if (e === "decision_attendue" || e === "decidee") return { ok: false, erreur: "L'avis a déjà été donné ou la situation est décidée : il ne se modifie pas." };
  if (e !== "avis_attendu") return { ok: false, erreur: "Le reporting de la période doit d'abord être confirmé par SOLREM." };
  if (!(AVIS as readonly string[]).includes(avis)) return { ok: false, erreur: "Choisissez un avis." };
  if (avis !== "Favorable" && commentaire.trim().length < 5) return { ok: false, erreur: "Motivez un avis réservé ou défavorable." };
  return { ok: true, avis: avis as Avis };
}

/**
 * Décision du pilotage PENA. Possible à toute étape avant la décision (décision du 17/12/2026 : le pilotage peut
 * valider directement, sans l'avis de l'administratrice) ; l'historique le mentionne (`mentions`).
 */
export function controlerDecision(
  s: Situation,
  reporting: StatutReporting | null,
  decision: string,
  motif: string,
): { ok: true; decision: Decision; mentions: string[] } | { ok: false; erreur: string } {
  const e = etape(s, reporting);
  if (e === "decidee") return { ok: false, erreur: "La situation est déjà décidée : la décision ne se modifie pas." };
  if (!(DECISIONS as readonly string[]).includes(decision)) return { ok: false, erreur: "Choisissez une décision." };
  if (decision !== "Validé" && motif.trim().length < 5) return { ok: false, erreur: "Le motif est obligatoire pour une validation avec réserve ou un refus." };
  const mentions: string[] = [];
  if (!s.avis) mentions.push("sans avis CDL");
  if (reporting !== "Confirmé par SOLREM") mentions.push(reporting ? `reporting non confirmé par SOLREM (${reporting})` : "sans reporting de la période");
  return { ok: true, decision: decision as Decision, mentions };
}

/** Ligne d'historique datée et signée, ajoutée à la fin (jamais réécrite). */
export function ajouterHistorique(historique: string, date: string, auteur: string, texteLigne: string): string {
  const [a, m, j] = date.split("-");
  const ligne = `${j}/${m}/${a} · ${auteur} · ${texteLigne.replace(/\s+/g, " ").trim()}`;
  return historique.trim() ? `${historique.trim()}\n${ligne}` : ligne;
}

/** Ligne saisie par SOLREM au dépôt (décision du 17/12/2026) : avancement de la situation (forfait) ou quantité (unité). */
export type LigneDepot = { posteId: string; poste: string; libelle: string; avancement: number | null; quantite: number | null; montantHT: number };

/** Lit un nombre décimal saisi à la française (« 60 », « 1,5 »). NaN si illisible. */
export function lireNombre(brut: string): number {
  const t = brut.replace(/[\s  %]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return Number.NaN;
  return Number(t);
}

/**
 * Lignes de la situation, par poste : champs `montant-<posteId>`, `avancement-<posteId>` (forfait, % de cette
 * situation) ou `quantite-<posteId>` (poste à l'unité). Une ligne n'est retenue que si son montant est rempli.
 */
export function lireLignesDepot(valeurs: Record<string, string>, postes: Poste[]): { lignes: LigneDepot[]; erreurs: string[] } {
  const lignes: LigneDepot[] = [];
  const erreurs: string[] = [];
  for (const p of trierPostes(postes)) {
    const brutMontant = (valeurs[`montant-${p.id}`] ?? "").trim();
    const brutAvancement = (valeurs[`avancement-${p.id}`] ?? "").trim();
    const brutQuantite = (valeurs[`quantite-${p.id}`] ?? "").trim();
    if (!brutMontant) {
      if (brutAvancement || brutQuantite) erreurs.push(`Poste ${p.poste} : montant HT manquant.`);
      continue;
    }
    const montantHT = lireMontant(brutMontant);
    if (Number.isNaN(montantHT) || montantHT <= 0) {
      erreurs.push(`Poste ${p.poste} : montant HT illisible.`);
      continue;
    }
    if (estForfait(p)) {
      const pc = lireNombre(brutAvancement);
      if (!brutAvancement || Number.isNaN(pc) || pc <= 0 || pc > 100) {
        erreurs.push(`Poste ${p.poste} : avancement facturé sur cette situation manquant ou hors de 0 à 100 %.`);
        continue;
      }
      lignes.push({ posteId: p.id, poste: p.poste, libelle: p.libelle, avancement: Math.round(pc * 100) / 10000, quantite: null, montantHT });
    } else {
      const q = lireNombre(brutQuantite);
      if (!brutQuantite || Number.isNaN(q) || q <= 0) {
        erreurs.push(`Poste ${p.poste} : quantité facturée (${p.unite || "unités"}) manquante ou illisible.`);
        continue;
      }
      lignes.push({ posteId: p.id, poste: p.poste, libelle: p.libelle, avancement: null, quantite: q, montantHT });
    }
  }
  if (lignes.length === 0 && erreurs.length === 0) erreurs.push("Indiquez au moins un poste facturé (montant et avancement ou quantité).");
  return { lignes, erreurs };
}
