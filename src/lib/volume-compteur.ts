// Volume du jour tiré du compteur de l'unité (index relevés par SOLREM), décision de C. Lacome du 10/12/2026 :
// quand deux relevés de compteur encadrent la période qui précède le prélèvement, le volume du compteur est
// prioritaire sur « débit de traitement × 24 h ». Module pur, testé.
import type { Volume } from "@/lib/conformite/regles";
import { dateCourte, nombre } from "@/lib/format";

export type RepereCompteur = { date: string; heure: string; index: number; debit: number | null };

export type VolumeCompteur = {
  m3: number;
  ecartM3: number; // écart d'index entre les deux relevés
  heures: number; // durée entre les deux relevés
  debut: { date: string; heure: string };
  fin: { date: string; heure: string };
  majorant: boolean; // relevés espacés de plus de 24 h : tout le volume compté est attribué au jour du prélèvement
};

const HEURE = /^(\d{1,2}):(\d{2})$/;

/** Minutes depuis l'origine, heure locale lue telle quelle (l'écart d'une heure au changement d'heure est négligé). */
function minutes(date: string, heure: string): number | null {
  const h = HEURE.exec(heure.trim());
  const [a, m, j] = date.split("-").map(Number);
  if (!h || !a || !m || !j) return null;
  return Date.UTC(a, m - 1, j) / 60000 + Number(h[1]) * 60 + Number(h[2]);
}

/**
 * Volume rejeté le jour du prélèvement, d'après le compteur :
 * - relevé de fin : relevé du jour du prélèvement au même débit de traitement, à défaut le premier relevé du jour ;
 * - relevé de début : le relevé de compteur qui le précède ;
 * - écart ≤ 24 h : écart d'index ramené à 24 h ; écart > 24 h : tout l'écart d'index (majorant, le jour exact
 *   du rejet n'étant pas connu).
 * Rien si l'index recule (compteur remis à zéro), si une heure manque ou si aucun relevé n'encadre la période.
 */
export function volumeCompteur(reperes: RepereCompteur[], date: string, debit: number | null): VolumeCompteur | null {
  const points = reperes
    .map((r) => ({ ...r, t: minutes(r.date, r.heure) }))
    .filter((r): r is RepereCompteur & { t: number } => r.t !== null)
    .sort((a, b) => a.t - b.t);
  const duJour = points.filter((r) => r.date === date);
  if (duJour.length === 0) return null;
  const memeDebit = debit === null ? [] : duJour.filter((r) => r.debit === debit);
  const fin = memeDebit.at(-1) ?? duJour[0];
  const debut = points.filter((r) => r.t < fin.t).at(-1);
  if (!debut) return null;
  const ecartM3 = fin.index - debut.index;
  const heures = (fin.t - debut.t) / 60;
  if (ecartM3 < 0 || heures <= 0) return null;
  const majorant = heures > 24;
  return {
    m3: majorant ? ecartM3 : (ecartM3 * 24) / heures,
    ecartM3,
    heures,
    debut: { date: debut.date, heure: debut.heure },
    fin: { date: fin.date, heure: fin.heure },
    majorant,
  };
}

/** Explication du volume du jour retenu, pour les écrans et le bilan (« 205 m³ (…) »). */
export function methodeVolume(v: Volume, debitM3h: number | null): string {
  if (v.methode === "mesure_24h") return "volume mesuré sur 24 h";
  // Débit instantané lu au passage ; SOLREM coupe la pompe entre deux visites quand le bassin est bas (précision
  // de C. Lacome, 10/12/2026) : le produit × 24 h suppose une marche continue, c'est un majorant.
  if (v.methode === "debit_x_24h") {
    return `débit instantané ${nombre(debitM3h ?? v.m3 / 24)} m³/h × 24 h, pompe supposée en marche toute la journée (majorant), faute de relevés de compteur`;
  }
  const c = v.compteur;
  const periode = `${nombre(c.ecartM3)} m³ au compteur du ${dateCourte(c.debut.date)} ${c.debut.heure} au ${dateCourte(c.fin.date)} ${c.fin.heure}`;
  return c.majorant ? `${periode}, relevés espacés de plus de 24 h : tout attribué au jour du prélèvement (majorant)` : `${periode} (${nombre(c.heures)} h), ramenés à 24 h`;
}
