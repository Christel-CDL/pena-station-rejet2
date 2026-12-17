// Modèle de l'écran « Vue d'ensemble » (maquettes/Main.dc.html), calculé sans accès réseau.
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { EvenementJournal, Parametre, Prelevement, Resultat } from "@/lib/airtable/mesures-regles";
import { alerteHydrocarbures, type Alerte, type PointHc } from "@/lib/alertes";
import {
  abattement,
  conformiteConcentration, conformiteSelonRejet,
  conformiteFlux,
  debitMaxConseille,
  fluxDuJour,
  reserves,
  volumeDuJour,
  type Abattement,
  type Etat,
  type Flux,
  type Mesure,
  type Referentiel,
  type Seuil,
  type Volume,
} from "@/lib/conformite/regles";
import { volumeCompteur } from "@/lib/volume-compteur";

export const POINTS_SORTIE = ["Sortie résine (eaux traitées)", "Regard du rejet"];
/** Rejet 2 après le décanteur lamellaire, avant l'unité de finition (autosurveillance LPL de 2026). */
export const POINT_SORTIE_DECANTEUR = "Sortie décanteur (avant unité de finition)";
export const POINTS_ENTREE = ["Bassin (eaux brutes)", "Entrée unité"];

// Ordre d'affichage (décisions du 09/12/2026) : d'abord les paramètres qui seront mesurés en continu
// (pH, conductivité, DCO) et les MES, puis la somme des métaux totaux (écran Résultats), puis les métaux
// suivis par SOLREM en commençant par le cuivre, puis le reste ; inconnus à la fin.
export const MESURES_AUTOMATIQUES = ["pH", "Conductivité", "DCO"];
/** Courbes permanentes tracées avant la somme des métaux totaux (Résultats : DCO et MES côte à côte). */
export const COURBES_AVANT_METAUX = [...MESURES_AUTOMATIQUES, "MES"];
export const METAUX_SOLREM = ["Cuivre", "Zinc", "Plomb", "Nickel", "Cadmium"];
/** Paramètres tracés en permanence (Résultats) ; les autres se choisissent un par un. */
export const PARAMETRES_PRINCIPAUX = [...COURBES_AVANT_METAUX, ...METAUX_SOLREM];
const ORDRE = [
  ...PARAMETRES_PRINCIPAUX,
  "Hydrocarbures totaux", "DBO5", "COT", "Azote global", "Phosphore total",
  "Chrome total", "Chrome hexavalent", "Mercure", "Arsenic", "Manganèse", "Étain", "Fer + Aluminium", "Fer", "Cobalt", "Argent", "Cyanures libres",
  "Indice phénols", "Ion fluorure", "Composés organiques halogénés (AOX)", "Dichlorométhane", "Nonylphénols",
  "Somme des 5 HAP", "Benzo(a)pyrène", "Anthracène", "PCB (somme des 7 congénères)",
  "Somme des BDE (28, 47, 99, 100, 153, 154)", "BDE 153", "BDE 183", "Tributylétain cation", "PFOS", "PFOA",
];
export const rang = (nom: string) => {
  const i = ORDRE.indexOf(nom);
  return i === -1 ? ORDRE.length : i;
};

export type Ligne = {
  parametre: Parametre;
  mesure: Mesure;
  reserves: string[];
  seuil: Seuil | null;
  etatConcentration: Etat;
  flux: Flux | null;
  etatFlux: Etat;
};

export type PointSerie = {
  libelle: string; // « 19/11 n°1 » : repérage par la date, jamais « Rejet n »
  date: string;
  debitM3h: number | null;
  recircule: boolean;
  mesure: Mesure;
};

export type VueEnsemble = {
  referentiel: Referentiel;
  analyse: Prelevement | null;
  volume: Volume | null;
  recircule: boolean;
  lignes: Ligne[];
  nonAnalyses: string[];
  debitMax: { parametre: string; m3h: number } | null;
  abattements: { parametre: string; valeur: Abattement }[];
  seriesCuivre: PointSerie[];
  seriesPh: PointSerie[];
  seuilsCuivre: { referentiel: Referentiel; concMax: number }[];
  journal: EvenementJournal[];
  nonValides: number;
};

export function estRetenu(p: Prelevement, inclureNonValides: boolean): boolean {
  return p.rejet === "Rejet 2" && (p.valide || inclureNonValides);
}

/** Libellés par date ; un n° d'ordre départage plusieurs prélèvements du même jour. */
export function libellesParDate(prelevements: Prelevement[]): Map<string, string> {
  const parDate = new Map<string, Prelevement[]>();
  for (const p of prelevements) parDate.set(p.date, [...(parDate.get(p.date) ?? []), p]);
  const libelles = new Map<string, string>();
  for (const [date, liste] of parDate) {
    const [, m, j] = date.split("-");
    liste.forEach((p, i) => libelles.set(p.id, liste.length > 1 ? `${j}/${m} n°${i + 1}` : `${j}/${m}`));
  }
  return libelles;
}

export function trierParDate(ps: Prelevement[]): Prelevement[] {
  // Même date : ordre du n° de rapport puis du nom, stable d'un affichage à l'autre.
  return [...ps].sort((a, b) => a.date.localeCompare(b.date) || a.numeroRapport.localeCompare(b.numeroRapport) || a.nom.localeCompare(b.nom));
}

/**
 * Volume du jour d'un prélèvement : mesuré sur 24 h, sinon compteur de l'unité (eaux traitées par l'unité
 * seulement), sinon débit × 24 h. La sortie du décanteur n'a pas de compteur propre.
 */
export function volumePrelevement(d: DonneesMesures, p: Prelevement): Volume | null {
  const compteur = POINTS_SORTIE.includes(p.point) ? volumeCompteur(d.compteur ?? [], p.date, p.debitM3h) : null;
  return volumeDuJour(p.volume24h, p.debitM3h, compteur);
}

/**
 * Résultats d'un prélèvement comparés au référentiel : concentration ET flux (AP du 23/01/2023, art. 4.3.9.1),
 * flux = concentration × volume du jour ; eaux recirculées : pas de flux rejeté. Triés dans l'ordre d'affichage.
 */
export function lignesAnalyse(d: DonneesMesures, p: Prelevement, referentiel: Referentiel): Ligne[] {
  const parametres = new Map(d.parametres.map((x) => [x.id, x]));
  const recircule = p.devenir === "Recirculé vers le bassin";
  const volume = volumePrelevement(d, p);
  const lignes: Ligne[] = [];
  for (const r of d.resultats.filter((x) => x.prelevementId === p.id)) {
    const parametre = parametres.get(r.parametreId);
    if (!parametre) continue;
    const seuil = d.seuils.find((s) => s.parametreId === parametre.id && s.referentiel === referentiel)?.seuil ?? null;
    const flux = fluxDuJour(r.mesure, volume, recircule);
    lignes.push({
      parametre,
      mesure: r.mesure,
      reserves: reserves(r.mesure.valeurRapportee),
      seuil,
      etatConcentration: conformiteSelonRejet(conformiteConcentration(r.mesure, seuil), recircule),
      flux: seuil?.fluxMax != null || flux?.type === "pas_de_rejet" ? flux : null,
      etatFlux: conformiteFlux(flux, seuil),
    });
  }
  return lignes.sort((a, b) => rang(a.parametre.nom) - rang(b.parametre.nom) || a.parametre.nom.localeCompare(b.parametre.nom));
}

export function construireVueEnsemble(
  d: DonneesMesures,
  referentiel: Referentiel,
  inclureNonValides: boolean,
): VueEnsemble {
  const seuilDe = (parametreId: string, ref: Referentiel) =>
    d.seuils.find((s) => s.parametreId === parametreId && s.referentiel === ref)?.seuil ?? null;
  const resultatsDe = (prelevementId: string) => d.resultats.filter((r) => r.prelevementId === prelevementId);

  const rejet2 = d.prelevements.filter((p) => p.rejet === "Rejet 2");
  const retenus = rejet2.filter((p) => estRetenu(p, inclureNonValides));
  const sorties = trierParDate(retenus.filter((p) => POINTS_SORTIE.includes(p.point)));
  const analyse = sorties.at(-1) ?? null;

  const recircule = analyse?.devenir === "Recirculé vers le bassin";
  const volume = analyse ? volumePrelevement(d, analyse) : null;

  const lignes: Ligne[] = analyse ? lignesAnalyse(d, analyse, referentiel) : [];

  const mesures = new Set(lignes.map((l) => l.parametre.id));
  const nonAnalyses = analyse
    ? d.parametres
        .filter((p) => p.suiviArrete && !mesures.has(p.id) && seuilDe(p.id, referentiel))
        .sort((a, b) => rang(a.nom) - rang(b.nom))
        .map((p) => p.nom)
    : [];

  // Abattement sur l'analyse retenue : eaux brutes du même jour (même rapport si possible).
  const abattements: VueEnsemble["abattements"] = [];
  if (analyse) {
    const entrees = retenus.filter((p) => POINTS_ENTREE.includes(p.point) && p.date === analyse.date);
    const entree = entrees.find((p) => p.numeroRapport && p.numeroRapport === analyse.numeroRapport) ?? (entrees.length === 1 ? entrees[0] : undefined);
    if (entree) {
      const resEntree = resultatsDe(entree.id);
      for (const l of lignes) {
        if (l.parametre.famille !== "Métaux") continue;
        const e = resEntree.find((r) => r.parametreId === l.parametre.id);
        const a = abattement(e?.mesure ?? null, l.mesure);
        if (a) abattements.push({ parametre: l.parametre.nom, valeur: a });
      }
    }
  }

  const libelles = libellesParDate(sorties);
  const serie = (nom: string): PointSerie[] => {
    const p = d.parametres.find((x) => x.nom === nom);
    if (!p) return [];
    return sorties.flatMap((s) => {
      const r = resultatsDe(s.id).find((x: Resultat) => x.parametreId === p.id);
      return r
        ? [{ libelle: libelles.get(s.id) ?? s.date, date: s.date, debitM3h: s.debitM3h, recircule: s.devenir === "Recirculé vers le bassin", mesure: r.mesure }]
        : [];
    });
  };

  const cuivre = d.parametres.find((x) => x.nom === "Cuivre");
  const seuilsCuivre = cuivre
    ? d.seuils
        .filter((s) => s.parametreId === cuivre.id && s.seuil.concMax !== null)
        .map((s) => ({ referentiel: s.referentiel, concMax: s.seuil.concMax as number }))
    : [];

  return {
    referentiel,
    analyse,
    volume,
    recircule,
    lignes,
    nonAnalyses,
    debitMax: recircule ? null : debitMaxConseille(lignes.map((l) => ({ parametre: l.parametre.nom, mesure: l.mesure, seuil: l.seuil }))),
    abattements,
    seriesCuivre: serie("Cuivre"),
    seriesPh: serie("pH"),
    seuilsCuivre,
    journal: [...d.journal].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    nonValides: rejet2.filter((p) => !p.valide).length,
  };
}

/**
 * Alerte hydrocarbures (70 % de la VLE, src/lib/alertes.ts) sur les analyses de sortie du rejet 2 retenues,
 * comparées à la VLE du référentiel affiché.
 */
export function alerteHcSortie(d: DonneesMesures, referentiel: Referentiel, inclureNonValides: boolean): Alerte | null {
  const hc = d.parametres.find((p) => p.nom === "Hydrocarbures totaux");
  if (!hc) return null;
  const sorties = d.prelevements.filter((p) => p.rejet === "Rejet 2" && estRetenu(p, inclureNonValides) && POINTS_SORTIE.includes(p.point));
  const points: PointHc[] = sorties.flatMap((s) => {
    const r = d.resultats.find((x) => x.prelevementId === s.id && x.parametreId === hc.id);
    return r ? [{ date: s.date, mesure: r.mesure }] : [];
  });
  const vle = d.seuils.find((s) => s.parametreId === hc.id && s.referentiel === referentiel)?.seuil.concMax ?? null;
  return alerteHydrocarbures(points, vle);
}

export type EtatRejetActuel = {
  libelle: string; // Ouvert, Fermé, Recirculation, À confirmer
  precision: string | null; // libellé du relevé quand il diffère (« Pas de rejet »)
  source: "releve" | "analyse";
  date: string;
  heure: string | null;
};

/**
 * État du rejet selon la dernière indication (demande du 17/12/2026) : relevé de passage retenu le plus
 * récent (date puis heure), sauf si la dernière analyse est d'une date postérieure ; à défaut de relevé,
 * devenir de la dernière analyse. Une recirculation n'est indiquée que si SOLREM l'a notée (relevé ou fiche).
 */
export function etatRejetActuel(
  etats: { date: string; heure: string; etat: string }[] | undefined,
  analyse: Pick<Prelevement, "date" | "devenir"> | null,
): EtatRejetActuel | null {
  const releve = [...(etats ?? [])]
    .filter((e) => e.date && e.etat)
    .sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure))
    .at(-1);
  if (releve && (!analyse || releve.date >= analyse.date)) {
    const libelle = releve.etat === "Rejet ouvert" ? "Ouvert" : releve.etat === "Pas de rejet" ? "Fermé" : releve.etat === "Recirculation" ? "Recirculation" : "À confirmer";
    return { libelle, precision: releve.etat === "Pas de rejet" ? "pas de rejet" : null, source: "releve", date: releve.date, heure: releve.heure || null };
  }
  if (!analyse) return null;
  const libelle = analyse.devenir === "Recirculé vers le bassin" ? "Recirculation" : analyse.devenir === "Rejeté au milieu" ? "Ouvert" : "À confirmer";
  return { libelle, precision: null, source: "analyse", date: analyse.date, heure: null };
}
