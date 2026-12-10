// Règles de conformité du rejet 2 : fonctions pures, testées (regles.test.ts).
// Sources : AP du 23/01/2023, art. 4.3.9.1 (VLE concentration ET flux, rejet 2) et 9.2.4
// (autosurveillance) ; règles d'affichage validées le 08/12/2026 (docs/regles-calcul.md).
import type { VolumeCompteur } from "@/lib/volume-compteur";

export const REFERENTIELS = ["VLE en vigueur", "VLE au 01/01/2027", "Proposition Antea vA"] as const;
export type Referentiel = (typeof REFERENTIELS)[number];

/** Clés courtes utilisées dans l'URL (?ref=…). */
export const CLES_REFERENTIEL: Record<string, Referentiel> = {
  vigueur: "VLE en vigueur",
  "2027": "VLE au 01/01/2027",
  antea: "Proposition Antea vA",
};

export function cleDuReferentiel(r: Referentiel): string {
  return Object.entries(CLES_REFERENTIEL).find(([, v]) => v === r)?.[0] ?? "vigueur";
}

/** Référentiel applicable à une date : VLE en vigueur jusqu'au 31/12/2026, puis VLE 2027. */
export function referentielApplicable(dateIso: string): Referentiel {
  return dateIso >= "2027-01-01" ? "VLE au 01/01/2027" : "VLE en vigueur";
}

export function referentielDepuisCle(cle: string | undefined, aujourdhuiIso: string): Referentiel {
  return (cle && CLES_REFERENTIEL[cle]) || referentielApplicable(aujourdhuiIso);
}

/** Résultat d'un paramètre, concentration déjà ramenée en mg/L (sauf pH, conductivité…). */
export type Mesure = {
  valeur: number | null;
  inferieurLQ: boolean;
  lq: number | null;
  unite: string;
  valeurRapportee: string;
};

export type Seuil = {
  concMax: number | null;
  concMin: number | null;
  /** Flux maximal en g/j (AP, rejet 2, débit de référence 1 012,17 m³/j). */
  fluxMax: number | null;
  unite: string;
  source: string;
  statut: string;
};

export type Etat = "conforme" | "non_conforme" | "non_interpretable" | "sans_seuil" | "sans_mesure" | "pas_de_rejet";

/** Les métaux Eurofins sont rendus en µg/L à partir du rejet 5 : comparaison toujours en mg/L. */
export function versMgL(valeur: number, unite: string): number {
  const u = unite.trim().toLowerCase().replace("μ", "µ");
  if (u === "µg/l" || u === "ug/l") return valeur / 1000;
  if (u === "ng/l") return valeur / 1_000_000;
  return valeur;
}

export function conformiteConcentration(mesure: Mesure | null, seuil: Seuil | null): Etat {
  if (!mesure || (mesure.valeur === null && !(mesure.inferieurLQ && mesure.lq !== null))) return "sans_mesure";
  if (!seuil || (seuil.concMax === null && seuil.concMin === null)) return "sans_seuil";
  if (mesure.inferieurLQ) {
    // < LQ n'est jamais 0 : conforme seulement si la LQ elle-même respecte la VLE.
    if (mesure.lq === null) return "non_interpretable";
    if (seuil.concMax !== null && mesure.lq > seuil.concMax) return "non_interpretable";
    return "conforme";
  }
  const v = mesure.valeur as number;
  if (seuil.concMax !== null && v > seuil.concMax) return "non_conforme";
  if (seuil.concMin !== null && v < seuil.concMin) return "non_conforme";
  return "conforme";
}

export type Volume =
  | { m3: number; methode: "mesure_24h" }
  | { m3: number; methode: "debit_x_24h" }
  | { m3: number; methode: "compteur"; compteur: VolumeCompteur };

/**
 * Volume du jour, dans cet ordre : volume réellement mesuré sur 24 h ; volume du compteur de l'unité entre les
 * relevés qui encadrent la période précédant le prélèvement (décision du 10/12/2026, `volume-compteur.ts`) ;
 * à défaut, débit de traitement lors de la mesure × 24 h (méthode demandée par Christel le 08/12/2026).
 */
export function volumeDuJour(
  volumeMesure24h: number | null,
  debitTraitementM3h: number | null,
  compteur: VolumeCompteur | null = null,
): Volume | null {
  if (volumeMesure24h !== null && volumeMesure24h > 0) return { m3: volumeMesure24h, methode: "mesure_24h" };
  if (compteur) return { m3: compteur.m3, methode: "compteur", compteur };
  if (debitTraitementM3h !== null && debitTraitementM3h > 0) return { m3: debitTraitementM3h * 24, methode: "debit_x_24h" };
  return null;
}

export type Flux =
  | { type: "valeur"; gj: number }
  | { type: "inferieur"; gj: number } // < LQ × volume
  | { type: "pas_de_rejet" };

/** Flux du jour en g/j = concentration (mg/L = g/m³) × volume (m³/j). */
export function fluxDuJour(mesure: Mesure | null, volume: Volume | null, recircule: boolean): Flux | null {
  if (recircule) return { type: "pas_de_rejet" };
  if (!mesure || !volume) return null;
  if (mesure.inferieurLQ) return mesure.lq === null ? null : { type: "inferieur", gj: mesure.lq * volume.m3 };
  if (mesure.valeur === null) return null;
  return { type: "valeur", gj: mesure.valeur * volume.m3 };
}

/**
 * Sans rejet au milieu (eaux recirculées vers le bassin), aucune conformité n'est jugée :
 * ces analyses servent seulement à vérifier l'efficacité du traitement (décision de C. Lacome, 08/12/2026).
 */
export function conformiteSelonRejet(etat: Etat, recircule: boolean): Etat {
  return recircule && (etat === "conforme" || etat === "non_conforme" || etat === "non_interpretable") ? "pas_de_rejet" : etat;
}

export function conformiteFlux(flux: Flux | null, seuil: Seuil | null): Etat {
  if (flux?.type === "pas_de_rejet") return "pas_de_rejet";
  if (!seuil || seuil.fluxMax === null) return "sans_seuil";
  if (!flux) return "sans_mesure";
  if (flux.type === "inferieur") return flux.gj <= seuil.fluxMax ? "conforme" : "non_interpretable";
  return flux.gj <= seuil.fluxMax ? "conforme" : "non_conforme";
}

/**
 * Débit maximal conseillé (m³/h) = VLE flux (g/j) ÷ concentration (g/m³) ÷ 24,
 * pour le paramètre le plus limitant. Proposition seulement : l'app ne commande pas les pompes.
 */
export function debitMaxConseille(
  lignes: { parametre: string; mesure: Mesure | null; seuil: Seuil | null }[],
): { parametre: string; m3h: number } | null {
  let meilleur: { parametre: string; m3h: number } | null = null;
  for (const l of lignes) {
    if (!l.mesure || l.mesure.inferieurLQ || l.mesure.valeur === null || l.mesure.valeur <= 0) continue;
    if (!l.seuil || l.seuil.fluxMax === null) continue;
    const m3h = l.seuil.fluxMax / l.mesure.valeur / 24;
    if (!meilleur || m3h < meilleur.m3h) meilleur = { parametre: l.parametre, m3h };
  }
  return meilleur;
}

export type Abattement = { pourcent: number; minorant: boolean };

/** Abattement (entrée − sortie) ÷ entrée, même jour. Sortie < LQ : « > x % » calculé avec la LQ. */
export function abattement(entree: Mesure | null, sortie: Mesure | null): Abattement | null {
  if (!entree || !sortie || entree.inferieurLQ || entree.valeur === null || entree.valeur <= 0) return null;
  if (sortie.inferieurLQ) {
    if (sortie.lq === null) return null;
    return { pourcent: ((entree.valeur - sortie.lq) / entree.valeur) * 100, minorant: true };
  }
  if (sortie.valeur === null) return null;
  return { pourcent: ((entree.valeur - sortie.valeur) / entree.valeur) * 100, minorant: false };
}

/** Réserves Eurofins portées dans le texte rendu : ▲ accréditation retirée, # délai dépassé. */
export function reserves(valeurRapportee: string): string[] {
  const r: string[] = [];
  if (valeurRapportee.includes("▲")) r.push("accréditation retirée");
  if (valeurRapportee.includes("#")) r.push("délai d'analyse dépassé");
  return r;
}
