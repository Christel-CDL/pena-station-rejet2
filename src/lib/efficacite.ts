// Modèle de l'écran « Efficacité » (maquettes/Efficacite.dc.html), calculé sans accès réseau.
// Abattement = (entrée − sortie) ÷ entrée, sur le même prélèvement (docs/regles-calcul.md).
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { EvenementJournal, Parametre, Prelevement } from "@/lib/airtable/mesures-regles";
import { abattement, type Abattement, type Mesure, type Referentiel } from "@/lib/conformite/regles";
import { POINTS_ENTREE, POINTS_SORTIE, POINT_SORTIE_DECANTEUR, estRetenu, libellesParDate, rang, trierParDate } from "@/lib/vue-ensemble";

/**
 * Fin de la mise en route (résine neuve) : prélèvements des 17, 18, 19 et 23/11/2026 inclus,
 * à distinguer visuellement (docs/regles-calcul.md, § Abattement ; PASSATION.md § 7).
 */
export const FIN_MISE_EN_ROUTE = "2026-11-23";
export const estMiseEnRoute = (date: string) => date <= FIN_MISE_EN_ROUTE;

/** Paramètres pour lesquels un abattement n'a pas de sens (grandeurs non « abattues »). */
const NON_ABATTABLES = ["pH", "Conductivité", "Température"];

export type Paire = {
  sortie: Prelevement;
  entree: Prelevement;
  libelle: string; // « 19/11 n°1 »
  miseEnRoute: boolean;
  mesures: Map<string, { entree: Mesure; sortie: Mesure; abattement: Abattement | null }>;
};

export type Palier = {
  debitM3h: number | null;
  paires: Paire[];
  contexte: string[];
};

export type Efficacite = {
  parametres: Parametre[]; // colonnes : au moins un abattement calculable (unité ou référence)
  paires: Paire[];
  sansEntree: string[]; // libellés des sorties sans eau brute appariée
  // Référence « avant finition » (décision du 09/12/2026) : campagnes LPL de 2026 en sortie du décanteur lamellaire,
  // appariées à l'entrée du décanteur (= point d'eaux brutes de SOLREM) : abattement du décanteur seul.
  reference: Paire[];
  referenceSansEntree: string[];
  paliers: Palier[];
  seuils: Map<string, { referentiel: Referentiel; concMax: number }[]>; // par paramètre, pour le graphique entrée → sortie
};

/**
 * Apparie chaque prélèvement d'eaux traitées à l'eau brute du même rapport (même n° de dossier Eurofins),
 * à défaut à l'unique eau brute du même jour. Sinon, pas d'abattement : rien n'est supposé.
 */
export function apparier(sortie: Prelevement, entrees: Prelevement[]): Prelevement | null {
  if (sortie.numeroRapport) {
    const meme = entrees.find((e) => e.numeroRapport === sortie.numeroRapport);
    if (meme) return meme;
  }
  const duJour = entrees.filter((e) => e.date === sortie.date);
  return duJour.length === 1 ? duJour[0] : null;
}

export function construireEfficacite(d: DonneesMesures, inclureNonValides: boolean, journal: EvenementJournal[] = d.journal): Efficacite {
  const parametres = new Map(d.parametres.map((p) => [p.id, p]));
  const retenus = d.prelevements.filter((p) => estRetenu(p, inclureNonValides));
  const sorties = trierParDate(retenus.filter((p) => POINTS_SORTIE.includes(p.point)));
  const sortiesDecanteur = trierParDate(retenus.filter((p) => p.point === POINT_SORTIE_DECANTEUR && p.date >= "2026-01-01"));
  const entrees = retenus.filter((p) => POINTS_ENTREE.includes(p.point));
  const libelles = libellesParDate(sorties);
  const libellesDecanteur = libellesParDate(sortiesDecanteur);
  const resultatsDe = (id: string) => d.resultats.filter((r) => r.prelevementId === id);

  const apparierTout = (liste: Prelevement[], noms: Map<string, string>, miseEnRoute: (date: string) => boolean) => {
    const paires: Paire[] = [];
    const sansEntree: string[] = [];
    for (const s of liste) {
      const e = apparier(s, entrees);
      const libelle = noms.get(s.id) ?? s.date;
      if (!e) {
        sansEntree.push(libelle);
        continue;
      }
      const resE = resultatsDe(e.id);
      const mesures: Paire["mesures"] = new Map();
      for (const rs of resultatsDe(s.id)) {
        const p = parametres.get(rs.parametreId);
        if (!p || NON_ABATTABLES.includes(p.nom)) continue;
        const re = resE.find((r) => r.parametreId === rs.parametreId);
        if (!re) continue;
        mesures.set(p.id, { entree: re.mesure, sortie: rs.mesure, abattement: abattement(re.mesure, rs.mesure) });
      }
      paires.push({ sortie: s, entree: e, libelle, miseEnRoute: miseEnRoute(s.date), mesures });
    }
    return { paires, sansEntree };
  };
  const { paires, sansEntree } = apparierTout(sorties, libelles, estMiseEnRoute);
  const { paires: reference, sansEntree: referenceSansEntree } = apparierTout(sortiesDecanteur, libellesDecanteur, () => false);

  const avecAbattement = new Set([...paires, ...reference].flatMap((p) => [...p.mesures].filter(([, m]) => m.abattement).map(([id]) => id)));
  const colonnes = [...avecAbattement]
    .map((id) => parametres.get(id) as Parametre)
    .sort((a, b) => rang(a.nom) - rang(b.nom) || a.nom.localeCompare(b.nom));

  // Paliers de débit (débit de traitement lors du prélèvement), du plus faible au plus fort.
  const parDebit = new Map<number | null, Paire[]>();
  for (const p of paires) parDebit.set(p.sortie.debitM3h, [...(parDebit.get(p.sortie.debitM3h) ?? []), p]);
  const paliers: Palier[] = [...parDebit.entries()]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([debitM3h, ps]) => {
      const dates = new Set(ps.map((p) => p.sortie.date));
      const contexte: string[] = [];
      if (ps.every((p) => p.miseEnRoute)) contexte.push("Mise en route (résine neuve)");
      else if (ps.some((p) => p.miseEnRoute)) contexte.push("En partie pendant la mise en route");
      if (ps.length === 1) contexte.push("Un seul prélèvement");
      // Faits datés du journal d'exploitation, avec leur source quand elle est renseignée.
      for (const ev of journal.filter((j) => dates.has(j.date)).sort((a, b) => a.date.localeCompare(b.date))) {
        const [, m, j] = ev.date.split("-");
        contexte.push(`${j}/${m} : ${ev.titre}${ev.source ? ` (${ev.source})` : ""}`);
      }
      return { debitM3h, paires: ps, contexte };
    });

  const seuils = new Map<string, { referentiel: Referentiel; concMax: number }[]>();
  for (const s of d.seuils) {
    if (s.seuil.concMax === null) continue;
    seuils.set(s.parametreId, [...(seuils.get(s.parametreId) ?? []), { referentiel: s.referentiel, concMax: s.seuil.concMax }]);
  }

  return { parametres: colonnes, paires, sansEntree, reference, referenceSansEntree, paliers, seuils };
}

/** « 84 % », « > 87 % » (sortie < LQ), « — » si non calculable. Arrondi à l'unité ; jamais au-dessus de 100 %. */
export function texteAbattement(a: Abattement | null | undefined): string {
  if (!a) return "—";
  const v = Math.round(Math.min(a.pourcent, 100));
  return `${a.minorant ? "> " : ""}${v} %`;
}
