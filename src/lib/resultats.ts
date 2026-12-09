// Modèle de l'écran « Résultats » (maquettes/Resultats.dc.html), calculé sans accès réseau.
import { COMPOSANTS_METAUX_TOTAUX, COMPOSANTS_METAUX_TOTAUX_2, PARAMETRE_METAUX_TOTAUX, PARAMETRE_METAUX_TOTAUX_2, seuilMetauxTotaux, sommeMetauxTotaux } from "@/lib/metaux-totaux";
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { Devenir, Parametre, Prelevement } from "@/lib/airtable/mesures-regles";
import type { Releve } from "@/lib/airtable/releves-regles";
import { conformiteConcentration, conformiteSelonRejet, reserves, type Etat, type Mesure, type Referentiel, type Seuil } from "@/lib/conformite/regles";
import { COURBES_AVANT_METAUX, METAUX_SOLREM, PARAMETRES_PRINCIPAUX, POINTS_SORTIE, POINT_SORTIE_DECANTEUR, estRetenu, libellesParDate, rang, trierParDate } from "@/lib/vue-ensemble";

export const PERIODES = { tout: "Depuis janvier 2026", "30j": "30 derniers jours", mois: "Mois en cours" } as const;
export type Periode = keyof typeof PERIODES;
export const SOURCES = { tout: "Laboratoire + in situ", labo: "Laboratoire", insitu: "In situ" } as const;
export type Source = keyof typeof SOURCES;

export const periodeDepuis = (v: string | undefined): Periode => (v && v in PERIODES ? (v as Periode) : "tout");
export const sourceDepuis = (v: string | undefined): Source => (v && v in SOURCES ? (v as Source) : "tout");

/** Première date incluse dans la période (null = pas de borne). */
export function debutPeriode(periode: Periode, aujourdhui: string): string | null {
  if (periode === "mois") return `${aujourdhui.slice(0, 7)}-01`;
  if (periode === "30j") {
    const d = new Date(`${aujourdhui}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 29);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

export type Cellule = { mesure: Mesure; etat: Etat; reserves: string[]; manquants?: string[] }; // manquants : somme partielle

export type LigneResultat = {
  prelevement: Prelevement;
  libelle: string; // « 19/11 n°1 » : la date seule, le point est porté par avantFinition
  avantFinition: boolean; // sortie du décanteur lamellaire, avant l'unité de finition (référence « avant »)
  cellules: Map<string, Cellule>; // par id de paramètre
};

export type Serie = {
  parametre: Parametre;
  seuil: Seuil | null;
  // Un point par prélèvement de la période, dans l'ordre des dates : les mêmes abscisses pour toutes les
  // courbes (décision du 09/12/2026). mesure = null : paramètre non analysé ce jour-là, rien n'est tracé.
  points: { libelle: string; mesure: Mesure | null; recircule: boolean; avantFinition: boolean; manquants?: string[] }[];
};

export type Resultats = {
  colonnes: Parametre[]; // tableau complet (fenêtre, export) : tous les paramètres de l'arrêté, analysés ou non, et ceux mesurés hors arrêté
  nonAnalyses: Set<string>; // colonnes sans aucune analyse sur la période
  colonnesTracees: Parametre[]; // paramètres représentés par une courbe (tableau de l'écran)
  lignes: LigneResultat[];
  series: Serie[]; // courbes permanentes, métaux totaux, métaux SOLREM, puis le paramètre choisi
  autres: { parametre: Parametre; mesure: boolean }[]; // paramètres sans courbe permanente, proposés au choix
  autre: Parametre | null; // paramètre choisi (tracé s'il est mesuré sur la période)
  releves: Releve[];
  nonValides: number;
  relevesNonValides: number;
};

export const estMetal = (p: Parametre) => p.famille === "Métaux";

/**
 * Résultats des eaux traitées du rejet 2, comparés au référentiel choisi. Seules les analyses
 * « Validé CDL » sont retenues, sauf aperçu administratrice. Les relevés in situ suivent la même règle.
 */
export function construireResultats(
  d: DonneesMesures,
  releves: Releve[],
  referentiel: Referentiel,
  inclureNonValides: boolean,
  periode: Periode,
  aujourdhui: string,
  autreId: string | null = null,
): Resultats {
  const debut = debutPeriode(periode, aujourdhui);
  const dansPeriode = (date: string) => (debut === null || date >= debut) && date <= aujourdhui;
  const parametres = new Map(d.parametres.map((p) => [p.id, p]));
  const seuilDe = (parametreId: string) => d.seuils.find((s) => s.parametreId === parametreId && s.referentiel === referentiel)?.seuil ?? null;

  // Eaux rejetées du rejet 2 : sortie de l'unité de finition et, en référence « avant finition », sortie du
  // décanteur lamellaire (campagnes LPL de 2026, décision du 09/12/2026). Les campagnes de 2025, antérieures
  // au décanteur, ne sont pas reprises.
  const sortiesRejet2 = d.prelevements.filter(
    (p) => p.rejet === "Rejet 2" && (POINTS_SORTIE.includes(p.point) || (p.point === POINT_SORTIE_DECANTEUR && p.date >= "2026-01-01")),
  );
  // Libellés calculés sur tous les prélèvements retenus, pour qu'un « n°2 » ne change pas avec la période.
  const retenus = trierParDate(sortiesRejet2.filter((p) => estRetenu(p, inclureNonValides)));
  const libelles = libellesParDate(retenus);
  const affiches = retenus.filter((p) => dansPeriode(p.date));

  const lignes: LigneResultat[] = affiches.map((p) => {
    const cellules = new Map<string, Cellule>();
    for (const r of d.resultats.filter((x) => x.prelevementId === p.id)) {
      if (!parametres.has(r.parametreId)) continue;
      cellules.set(r.parametreId, { mesure: r.mesure, etat: conformiteSelonRejet(conformiteConcentration(r.mesure, seuilDe(r.parametreId)), p.devenir === "Recirculé vers le bassin"), reserves: reserves(r.mesure.valeurRapportee) });
    }
    return { prelevement: p, libelle: libelles.get(p.id) ?? p.date, avantFinition: p.point === POINT_SORTIE_DECANTEUR, cellules };
  });

  const presents = new Set(lignes.flatMap((l) => [...l.cellules.keys()]));
  const ordre = (a: Parametre, b: Parametre) => rang(a.nom) - rang(b.nom) || a.nom.localeCompare(b.nom);
  const colonnes = [...presents].map((id) => parametres.get(id) as Parametre).sort(ordre);

  // Sommes des métaux totaux de l'AP (calculées), ajoutées aux cellules de chaque prélèvement.
  const nomDe = (id: string) => parametres.get(id)?.nom ?? "";
  const seuilSomme = seuilMetauxTotaux(referentiel);
  for (const l of lignes) {
    const parNom = new Map([...l.cellules].map(([id, c]) => [nomDe(id), c.mesure]));
    for (const [parametre, composants] of [[PARAMETRE_METAUX_TOTAUX, COMPOSANTS_METAUX_TOTAUX], [PARAMETRE_METAUX_TOTAUX_2, COMPOSANTS_METAUX_TOTAUX_2]] as const) {
      const s = sommeMetauxTotaux(parNom, composants);
      if (!s) continue;
      const etat = conformiteSelonRejet(conformiteConcentration(s.mesure, seuilSomme), l.prelevement.devenir === "Recirculé vers le bassin");
      l.cellules.set(parametre.id, { mesure: s.mesure, etat, reserves: [], manquants: s.manquants });
    }
  }
  const sommes = [PARAMETRE_METAUX_TOTAUX, PARAMETRE_METAUX_TOTAUX_2];
  const sommesPresentes = sommes.filter((p) => lignes.some((l) => l.cellules.has(p.id)));

  // Tableau complet : chaque paramètre de l'arrêté a sa colonne, même non analysé (« — »), pour que
  // l'absence d'analyse se voie ; les sommes de métaux totaux suivent les métaux.
  const tous = [...d.parametres.filter((p) => p.suiviArrete || presents.has(p.id))].sort(ordre);
  const dernierMetal = tous.findLastIndex((p) => estMetal(p));
  const colonnesCompletes = [...tous.slice(0, dernierMetal + 1), ...sommes, ...tous.slice(dernierMetal + 1)];
  const nonAnalyses = new Set(colonnesCompletes.filter((p) => !presents.has(p.id) && !sommesPresentes.includes(p)).map((p) => p.id));

  // Courbes permanentes (décision du 09/12/2026) : pH, conductivité, DCO, MES, puis la somme des métaux
  // totaux, puis les métaux suivis par SOLREM en commençant par le cuivre. Tout autre paramètre (ceux de
  // l'arrêté, mesurés ou non) se choisit dans la liste : pas de courbe permanente.
  const avant = colonnes.filter((p) => COURBES_AVANT_METAUX.includes(p.nom));
  const metaux = colonnes.filter((p) => METAUX_SOLREM.includes(p.nom));
  const autres = d.parametres
    .filter((p) => !PARAMETRES_PRINCIPAUX.includes(p.nom) && (p.suiviArrete || presents.has(p.id)))
    .sort((a, b) => rang(a.nom) - rang(b.nom) || a.nom.localeCompare(b.nom))
    .map((p) => ({ parametre: p, mesure: presents.has(p.id) }));
  const autre = autres.find((a) => a.parametre.id === autreId)?.parametre ?? null;
  const courbe = (p: Parametre): Serie => ({
      parametre: p,
      seuil: seuilDe(p.id),
      points: lignes.map((l) => {
        const c = l.cellules.get(p.id);
        return { libelle: l.libelle, mesure: c?.mesure ?? null, recircule: l.prelevement.devenir === "Recirculé vers le bassin", avantFinition: l.avantFinition, manquants: c?.manquants };
      }),
    });
  const somme = (parametre: Parametre): Serie => ({ ...courbe(parametre), seuil: seuilSomme });
  // Seconde somme de l'AP après les métaux SOLREM (la première reste à la place du cuivre, décision du 09/12/2026).
  const series: Serie[] = [
    ...avant.map(courbe),
    somme(PARAMETRE_METAUX_TOTAUX),
    ...metaux.map(courbe),
    somme(PARAMETRE_METAUX_TOTAUX_2),
    ...(autre ? [courbe(autre)] : []),
  ].filter((s) => s.points.some((pt) => pt.mesure !== null));
  const colonnesTracees = series.map((s) => s.parametre);

  const relevesRetenus = releves
    .filter((r) => (r.valide || inclureNonValides) && dansPeriode(r.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure));

  return {
    colonnes: colonnesCompletes,
    nonAnalyses,
    colonnesTracees,
    lignes,
    series,
    autres,
    autre,
    releves: relevesRetenus,
    nonValides: sortiesRejet2.filter((p) => !p.valide && dansPeriode(p.date)).length,
    relevesNonValides: releves.filter((r) => !r.valide && dansPeriode(r.date)).length,
  };
}

/** Graduation haute « ronde » couvrant les valeurs et le seuil, avec 15 % de marge. */
export function echelleHaute(valeurs: number[]): number {
  const max = Math.max(0, ...valeurs.filter((v) => Number.isFinite(v)));
  if (max <= 0) return 1;
  const brut = max * 1.15;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * puissance >= brut) return f * puissance;
  return 10 * puissance;
}

export const DEVENIRS: Exclude<Devenir, "">[] = ["Rejeté au milieu", "Recirculé vers le bassin", "À confirmer"];

/** Libellé court de la colonne « Rejet au milieu » (maquette : « Non · recirculé », « Oui · à confirmer »…). */
export function libelleDevenir(d: Devenir): string {
  if (d === "Rejeté au milieu") return "Oui";
  if (d === "Recirculé vers le bassin") return "Non · recirculé";
  if (d === "À confirmer") return "À confirmer";
  return "Non renseigné";
}

/**
 * Qui peut changer « Rejet au milieu » : l'administratrice toujours (correction) ; SOLREM
 * seulement tant que la valeur n'est pas arrêtée (vide ou « À confirmer »).
 */
export function peutChangerDevenir(actuel: Devenir, peutSaisir: boolean, peutCorriger: boolean): boolean {
  if (peutCorriger) return true;
  return peutSaisir && (actuel === "" || actuel === "À confirmer");
}

/** Cellule CSV : séparateur « ; » et virgule décimale (Excel en français) ; guillemets échappés. */
export function celluleCsv(v: string): string {
  // Neutralise les formules (=, +, -, @) qu'Excel exécuterait à l'ouverture.
  const sur = /^[=+\-@]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v;
  return /[;"\n\r]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
}

/** Valeur d'une cellule, sans unité : métaux en µg/L, autres paramètres dans leur unité ; < LQ conservé, jamais 0. */
export function valeurCellule(m: Mesure, metal: boolean, format: (n: number) => string): string {
  const base = m.inferieurLQ ? m.lq : m.valeur;
  if (base === null) return m.inferieurLQ ? "< LQ" : "—";
  const v = metal && m.unite === "mg/L" ? base * 1000 : base;
  return `${m.inferieurLQ ? "< " : ""}${format(v)}`;
}

/** Repères de la cellule : ▲ accréditation retirée, # délai dépassé, ⚠ non interprétable (LQ > VLE). */
export function reperesCellule(c: Cellule): string {
  const r: string[] = [];
  if (c.reserves.includes("accréditation retirée")) r.push("▲");
  if (c.reserves.includes("délai d'analyse dépassé")) r.push("#");
  if (c.etat === "non_interpretable") r.push("⚠");
  return r.join(" ");
}

/** Unité d'affichage d'une colonne. */
export function uniteColonne(p: Parametre): string {
  if (estMetal(p) && (p.unite === "mg/L" || p.unite === "")) return "µg/L";
  return p.unite === "unité pH" ? "" : p.unite;
}
