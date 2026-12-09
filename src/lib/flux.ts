// Modèle de l'écran « Flux » (maquettes/Flux.dc.html), calculé sans accès réseau.
// Flux du jour = concentration × volume du jour ; VLE flux de l'AP du 23/01/2023 (docs/regles-calcul.md).
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { Parametre, Prelevement } from "@/lib/airtable/mesures-regles";
import {
  conformiteFlux,
  debitMaxConseille,
  fluxDuJour,
  volumeDuJour,
  type Etat,
  type Flux,
  type Referentiel,
  type Seuil,
  type Volume,
} from "@/lib/conformite/regles";
import { POINTS_SORTIE, POINT_SORTIE_DECANTEUR, estRetenu, libellesParDate, rang, trierParDate } from "@/lib/vue-ensemble";

export type CelluleFlux = { flux: Flux | null; etat: Etat; pourcent: number | null };

export type LigneFlux = {
  prelevement: Prelevement;
  libelle: string;
  volume: Volume | null;
  recircule: boolean;
  aConfirmer: boolean;
  avantFinition: boolean; // sortie du décanteur lamellaire (campagne LPL 2026), référence « avant finition »
  cellules: Map<string, CelluleFlux>;
  debitMax: { parametre: string; m3h: number } | null;
};

export type ColonneFlux = { parametre: Parametre; seuil: Seuil & { fluxMax: number } };

export type DonneesFlux = { colonnes: ColonneFlux[]; lignes: LigneFlux[]; nonValides: number };

export const RECIRCULE = "Recirculé vers le bassin";

/**
 * Flux du rejet 2 pour chaque prélèvement d'eaux traitées retenu, comparés à la VLE flux du référentiel choisi.
 * Eaux recirculées : pas de rejet, ni flux ni conformité (décision du 08/12/2026).
 * Devenir « À confirmer » : calculé comme si les eaux avaient été rejetées (prudence), et signalé.
 * Référence « avant finition » (décision du 09/12/2026) : campagnes LPL de 2026 en sortie du décanteur lamellaire
 * (bilans 24 h, volume mesuré), rejetées au milieu à l'époque ; en tête, repérées, sans débit conseillé.
 */
export function construireFlux(d: DonneesMesures, referentiel: Referentiel, inclureNonValides: boolean): DonneesFlux {
  const parametres = new Map(d.parametres.map((p) => [p.id, p]));
  const seuilDe = (id: string) => d.seuils.find((s) => s.parametreId === id && s.referentiel === referentiel)?.seuil ?? null;
  const rejet2 = d.prelevements.filter(
    (p) => p.rejet === "Rejet 2" && (POINTS_SORTIE.includes(p.point) || (p.point === POINT_SORTIE_DECANTEUR && p.date >= "2026-01-01")),
  );
  const sorties = trierParDate(rejet2.filter((p) => estRetenu(p, inclureNonValides)));
  const libelles = libellesParDate(sorties);

  const lignes: LigneFlux[] = sorties.map((p) => {
    const avantFinition = p.point === POINT_SORTIE_DECANTEUR;
    const recircule = !avantFinition && p.devenir === RECIRCULE;
    const volume = volumeDuJour(p.volume24h, p.debitM3h);
    const resultats = d.resultats.filter((r) => r.prelevementId === p.id);
    const cellules = new Map<string, CelluleFlux>();
    for (const r of resultats) {
      const seuil = seuilDe(r.parametreId);
      if (!parametres.has(r.parametreId) || seuil?.fluxMax == null) continue;
      const flux = fluxDuJour(r.mesure, volume, recircule);
      const pourcent = flux && flux.type !== "pas_de_rejet" ? (flux.gj / seuil.fluxMax) * 100 : null;
      cellules.set(r.parametreId, { flux, etat: conformiteFlux(flux, seuil), pourcent });
    }
    const debitMax = recircule || avantFinition
      ? null
      : debitMaxConseille(resultats.map((r) => ({ parametre: parametres.get(r.parametreId)?.nom ?? "", mesure: r.mesure, seuil: seuilDe(r.parametreId) })));
    return {
      prelevement: p,
      libelle: libelles.get(p.id) ?? p.date,
      volume,
      recircule,
      aConfirmer: !avantFinition && !recircule && p.devenir !== "Rejeté au milieu",
      avantFinition,
      cellules,
      debitMax,
    };
  });

  const presents = new Set(lignes.flatMap((l) => [...l.cellules.keys()]));
  const colonnes: ColonneFlux[] = [...presents]
    .map((id) => ({ parametre: parametres.get(id) as Parametre, seuil: seuilDe(id) as Seuil & { fluxMax: number } }))
    .sort((a, b) => rang(a.parametre.nom) - rang(b.parametre.nom) || a.parametre.nom.localeCompare(b.parametre.nom));

  return { colonnes, lignes, nonValides: rejet2.filter((p) => !p.valide).length };
}

/** Regroupe les lignes recirculées consécutives (« 17/11 – 19/11 ») pour alléger le tableau. */
export function regrouper(lignes: LigneFlux[]): ({ type: "ligne"; ligne: LigneFlux } | { type: "recircule"; lignes: LigneFlux[] })[] {
  const out: ({ type: "ligne"; ligne: LigneFlux } | { type: "recircule"; lignes: LigneFlux[] })[] = [];
  for (const l of lignes) {
    const dernier = out.at(-1);
    if (l.recircule && dernier?.type === "recircule") dernier.lignes.push(l);
    else out.push(l.recircule ? { type: "recircule", lignes: [l] } : { type: "ligne", ligne: l });
  }
  return out;
}
