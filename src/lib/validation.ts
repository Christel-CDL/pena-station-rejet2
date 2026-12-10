// File de validation des analyses (PASSATION § 5 bis) : rien n'entre dans les tableaux de bord ni dans les
// calculs de conformité avant la validation par l'administratrice (case « Validé CDL »). À la validation,
// alerte immédiate si une VLE est dépassée (concentration ou flux) sur les eaux traitées du rejet 2.
// Module pur, testé.
import type { DonneesMesures } from "@/lib/airtable/mesures";
import type { Prelevement } from "@/lib/airtable/mesures-regles";
import { alerteHydrocarbures, type Alerte } from "@/lib/alertes";
import { referentielApplicable, type Referentiel, type Volume } from "@/lib/conformite/regles";
import { dateLongue, nombre } from "@/lib/format";
import { POINTS_SORTIE, lignesAnalyse, volumePrelevement, type Ligne } from "@/lib/vue-ensemble";

export type AnalyseAValider = {
  prelevement: Prelevement;
  sortie: boolean; // eaux traitées : comparées aux VLE ; eaux brutes : pour information
  referentiel: Referentiel; // référentiel applicable à la date du prélèvement
  lignes: Ligne[];
  volume: Volume | null; // volume du jour retenu pour le flux
  depassements: Alerte[];
  alerteHc: Alerte | null; // hydrocarbures de cette analyse ≥ 70 % de la VLE (eaux traitées)
};

/** Prélèvement en attente de validation : même règle que la file de l'onglet Validation. */
export function estAValider(p: Prelevement): boolean {
  return p.rejet === "Rejet 2" && !p.valide;
}

/** Nombre d'analyses à valider, pour la pastille de l'onglet Validation (demande du 10/12/2026). */
export function nombreAValider(prelevements: Prelevement[]): number {
  return prelevements.filter(estAValider).length;
}

/** Prélèvements du rejet 2 non validés, du plus ancien au plus récent. */
export function analysesAValider(d: DonneesMesures): AnalyseAValider[] {
  return d.prelevements
    .filter(estAValider)
    .sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom))
    .map((p) => {
      const referentiel = referentielApplicable(p.date);
      const sortie = POINTS_SORTIE.includes(p.point);
      const lignes = lignesAnalyse(d, p, referentiel);
      const hc = sortie ? lignes.find((l) => l.parametre.nom === "Hydrocarbures totaux") : undefined;
      return {
        prelevement: p,
        sortie,
        referentiel,
        lignes,
        volume: volumePrelevement(d, p),
        depassements: sortie ? depassementsVle(p, lignes, referentiel) : [],
        alerteHc: hc ? alerteHydrocarbures([{ date: p.date, mesure: hc.mesure }], hc.seuil?.concMax ?? null) : null,
      };
    });
}

/** Dépassements de VLE (concentration et flux affichés séparément, jamais de « × n »). */
export function depassementsVle(p: Prelevement, lignes: Ligne[], referentiel: Referentiel): Alerte[] {
  const quand = `prélèvement du ${dateLongue(p.date)}${p.numeroRapport ? ` (rapport ${p.numeroRapport})` : ""}`;
  const alertes: Alerte[] = [];
  for (const l of lignes) {
    const conc = l.etatConcentration === "non_conforme";
    const flux = l.etatFlux === "non_conforme";
    if (!conc && !flux) continue;
    const u = l.mesure.unite || l.seuil?.unite || "";
    const valeur = l.mesure.valeur === null ? "—" : `${nombre(l.mesure.valeur)}${u ? ` ${u}` : ""}`;
    const details = [
      conc && l.seuil ? `concentration ${valeur} pour une VLE de ${l.seuil.concMin !== null && l.seuil.concMax !== null ? `${nombre(l.seuil.concMin)} – ${nombre(l.seuil.concMax)}` : nombre(l.seuil.concMax ?? l.seuil.concMin ?? 0)}${u ? ` ${u}` : ""}` : "",
      flux && l.flux?.type !== "pas_de_rejet" && l.flux && l.seuil?.fluxMax != null ? `flux ${nombre(l.flux.gj)} g/j pour une VLE de ${nombre(l.seuil.fluxMax)} g/j` : "",
    ].filter(Boolean);
    alertes.push({
      code: "vle",
      titre: `Dépassement de VLE : ${l.parametre.nom}`,
      detail: `${details.join(" ; ")} (${referentiel}, ${quand}).`,
    });
  }
  return alertes;
}
