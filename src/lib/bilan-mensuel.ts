// Bilan mensuel d'autosurveillance du rejet 2, destiné à l'inspection (décision du 09/12/2026).
// Module pur, testé (bilan-mensuel.test.ts) : aucune donnée n'est inventée.
// Contenu : prélèvements validés du mois au rejet 2 (eaux traitées et sortie du décanteur),
// conformité concentration ET flux (AP du 23/01/2023, art. 4.3.9.1), paramètres de l'arrêté non analysés,
// journal d'exploitation du mois, commentaires d'analyse validés. Règles sourcées et commentaires séparés.
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { EvenementJournal, Prelevement } from "@/lib/airtable/mesures-regles";
import type { Commentaire } from "@/lib/commentaires";
import { referentielApplicable, volumeDuJour, type Referentiel, type Volume } from "@/lib/conformite/regles";
import { POINTS_SORTIE, POINT_SORTIE_DECANTEUR, lignesAnalyse, libellesParDate, rang, trierParDate, type Ligne } from "@/lib/vue-ensemble";

export type PrelevementBilan = {
  prelevement: Prelevement;
  libelle: string;
  avantFinition: boolean;
  recircule: boolean;
  volume: Volume | null;
  lignes: Ligne[];
  depassementsConcentration: string[];
  depassementsFlux: string[];
  nonInterpretables: string[];
};

export type Bilan = {
  mois: string; // AAAA-MM
  debut: string;
  fin: string;
  referentiel: Referentiel;
  prelevements: PrelevementBilan[];
  /** Prélèvements du mois au rejet 2 pas encore validés : exclus du bilan, signalés. */
  nonValides: number;
  parametresNonAnalyses: string[];
  journal: EvenementJournal[];
  commentaires: Commentaire[];
  synthese: { prelevements: number; rejetes: number; recircules: number; depassementsConcentration: number; depassementsFlux: number };
};

/** "2026-11" valide (mois entre 2020 et 2099), sinon null. */
export function moisDepuis(v: string | undefined): string | null {
  return v && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v) ? v : null;
}

/** Mois précédant la date (AAAA-MM-JJ) : le bilan porte par défaut sur le dernier mois complet. */
export function moisPrecedent(aujourdhuiIso: string): string {
  const [a, m] = aujourdhuiIso.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

export function bornesDuMois(mois: string): { debut: string; fin: string } {
  const [a, m] = mois.split("-").map(Number);
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { debut: `${mois}-01`, fin: `${mois}-${String(dernier).padStart(2, "0")}` };
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function libelleMois(mois: string): string {
  const [a, m] = mois.split("-").map(Number);
  return `${MOIS[m - 1]} ${a}`;
}

export function construireBilan(d: DonneesMesures, commentaires: Commentaire[], mois: string): Bilan {
  const { debut, fin } = bornesDuMois(mois);
  // Référentiel applicable à la période (VLE en vigueur jusqu'au 31/12/2026, puis VLE 2027) ; jamais la proposition Antea.
  const referentiel = referentielApplicable(debut);
  const dansMois = (date: string) => date >= debut && date <= fin;
  const auRejet = d.prelevements.filter(
    (p) => p.rejet === "Rejet 2" && dansMois(p.date) && (POINTS_SORTIE.includes(p.point) || p.point === POINT_SORTIE_DECANTEUR),
  );
  const retenus = trierParDate(auRejet.filter((p) => p.valide));
  const libelles = libellesParDate(retenus);

  const prelevements: PrelevementBilan[] = retenus.map((p) => {
    const lignes = lignesAnalyse(d, p, referentiel);
    const noms = (f: (l: Ligne) => boolean) => lignes.filter(f).map((l) => l.parametre.nom);
    return {
      prelevement: p,
      libelle: libelles.get(p.id) ?? p.date,
      avantFinition: p.point === POINT_SORTIE_DECANTEUR,
      recircule: p.devenir === "Recirculé vers le bassin",
      volume: volumeDuJour(p.volume24h, p.debitM3h),
      lignes,
      depassementsConcentration: noms((l) => l.etatConcentration === "non_conforme"),
      depassementsFlux: noms((l) => l.etatFlux === "non_conforme"),
      nonInterpretables: noms((l) => l.etatConcentration === "non_interpretable" || l.etatFlux === "non_interpretable"),
    };
  });

  const analyses = new Set(prelevements.flatMap((p) => p.lignes.map((l) => l.parametre.id)));
  const aSeuil = new Set(d.seuils.filter((s) => s.referentiel === referentiel).map((s) => s.parametreId));
  const parametresNonAnalyses = d.parametres
    .filter((p) => p.suiviArrete && aSeuil.has(p.id) && !analyses.has(p.id))
    .sort((a, b) => rang(a.nom) - rang(b.nom) || a.nom.localeCompare(b.nom))
    .map((p) => p.nom);

  const journal = d.journal.filter((e) => dansMois(e.date)).sort((a, b) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre));
  // Commentaires : seulement les validés, datés du mois (règle de diffusion à l'inspection, 09/12/2026).
  const valides = commentaires.filter((c) => c.statut === "Validé" && dansMois(c.date)).sort((a, b) => a.date.localeCompare(b.date));

  const rejetes = prelevements.filter((p) => !p.recircule);
  return {
    mois,
    debut,
    fin,
    referentiel,
    prelevements,
    nonValides: auRejet.filter((p) => !p.valide).length,
    parametresNonAnalyses,
    journal,
    commentaires: valides,
    synthese: {
      prelevements: prelevements.length,
      rejetes: rejetes.length,
      recircules: prelevements.length - rejetes.length,
      depassementsConcentration: rejetes.reduce((n, p) => n + p.depassementsConcentration.length, 0),
      depassementsFlux: rejetes.reduce((n, p) => n + p.depassementsFlux.length, 0),
    },
  };
}
