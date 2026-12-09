// Alertes d'exploitation (demande de Christel Lacome du 09/12/2026). Module pur, testé.
// - Saisie terrain : pH de sortie hors plage, boues du décanteur lamellaire ou hydrocarbures du séparateur
//   au-delà du seuil de vidange → e-mail aux comptes administratrice et pilotage ; la vidange est en plus
//   inscrite au journal (« Vidange », statut « Ouvert ») pour que la demande au vidangeur soit faite.
// - Analyses : hausse significative des hydrocarbures en sortie (règle proposée, à valider).
// L'application ne contacte pas le vidangeur elle-même : elle prévient ceux qui passent la commande.
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { accesActif } from "@/lib/auth/acces";
import type { Mesure } from "@/lib/conformite/regles";
import type { NouvelEvenement } from "@/lib/exploitation";
import { dateLongue, nombre } from "@/lib/format";
import { PH_MAX, PH_MIN, type Saisie } from "@/lib/saisie-regles";

/** Prestataire vidangeur actuel (décanteur lamellaire et séparateur d'hydrocarbures intégré). */
export const PRESTATAIRE_VIDANGE = "SANEO";

export type Alerte = { code: "ph" | "boues" | "separateur" | "hydrocarbures"; titre: string; detail: string };

export type SeuilsVidange = { seuilBouesCm: number | null; seuilHcSeparateurCm: number | null };

const cm = (v: number) => `${nombre(v)} cm`;

/** Alertes d'une saisie terrain. Un seuil « à renseigner » ne déclenche rien (aucune valeur supposée). */
export function alertesSaisie(s: Saisie, seuils: SeuilsVidange): Alerte[] {
  const quand = `${dateLongue(s.date)} à ${s.heure}`;
  const alertes: Alerte[] = [];
  const ph = s.mesures.phSortie;
  if (ph !== undefined && (ph < PH_MIN || ph > PH_MAX)) {
    alertes.push({
      code: "ph",
      titre: "pH de sortie hors de la plage 5,5 – 8,5",
      detail: `pH sortie ${nombre(ph)} relevé le ${quand}, état du rejet : ${s.etat.toLowerCase()}.`,
    });
  }
  const boues = s.mesures.bouesDecanteur;
  if (boues !== undefined && seuils.seuilBouesCm !== null && boues >= seuils.seuilBouesCm) {
    alertes.push({
      code: "boues",
      titre: "Décanteur lamellaire : vidange des boues à demander",
      detail: `Hauteur de boues ${cm(boues)} relevée le ${quand} (seuil de vidange : ${cm(seuils.seuilBouesCm)}).`,
    });
  }
  const hc = s.mesures.hcSeparateur;
  if (hc !== undefined && seuils.seuilHcSeparateurCm !== null && hc >= seuils.seuilHcSeparateurCm) {
    alertes.push({
      code: "separateur",
      titre: "Séparateur d'hydrocarbures : vidange à demander",
      detail: `Couche d'hydrocarbures ${cm(hc)} relevée le ${quand} (seuil de vidange : ${cm(seuils.seuilHcSeparateurCm)}).`,
    });
  }
  return alertes;
}

/** Une seule demande de vidange au journal pour le décanteur et son séparateur intégré. */
export function evenementVidange(s: Saisie, alertes: Alerte[], organisme: string | null): NouvelEvenement | null {
  const v = alertes.filter((a) => a.code === "boues" || a.code === "separateur");
  if (v.length === 0) return null;
  return {
    date: s.date,
    titre: `Demande de vidange au prestataire vidangeur (${PRESTATAIRE_VIDANGE})`,
    type: "Vidange",
    statut: "Ouvert",
    description: [...v.map((a) => a.detail), `Demande d'intervention à adresser à ${PRESTATAIRE_VIDANGE} ; passer l'événement à « Résolu » une fois la vidange faite (date, bordereau).`].join(" "),
    incidence: "Risque d'entraînement de boues ou d'hydrocarbures vers la filière de finition si la vidange tarde.",
    source: `Saisie terrain du ${dateLongue(s.date)} à ${s.heure}${organisme ? ` (${organisme})` : ""}`,
    presenceSolrem: organisme === "SOLREM",
  };
}

/** Destinataires des alertes : comptes administratrice et pilotage actifs, accès non échu (relus dans Airtable). */
export function destinatairesAlertes(utilisateurs: Utilisateur[], maintenant: Date = new Date()): string[] {
  const adresses = utilisateurs
    .filter((u) => (u.role === "admin" || u.role === "pilotage") && u.actif && accesActif(u.finAcces, maintenant) && u.email)
    .map((u) => u.email);
  return [...new Set(adresses)];
}

// Hausse significative des hydrocarbures (règle proposée le 09/12/2026, à valider par l'administratrice).
export const HAUSSE_HC_FACTEUR = 1.5; // dernière valeur quantifiée ≥ 1,5 × la précédente
export const HAUSSE_HC_PART_VLE = 0.5; // ou dernière valeur ≥ 50 % de la VLE en concentration

export type PointHc = { date: string; mesure: Mesure };

/**
 * Compare la dernière analyse de sortie à la précédente. Une valeur < LQ n'est jamais 0 :
 * passage de « < LQ » à une valeur quantifiée = apparition, signalée si elle dépasse la LQ précédente
 * d'au moins le facteur retenu ; deux valeurs < LQ ne déclenchent rien.
 */
export function alerteHydrocarbures(points: PointHc[], vleMgL: number | null): Alerte | null {
  const tries = [...points].filter((p) => p.mesure.valeur !== null || p.mesure.lq !== null).sort((a, b) => a.date.localeCompare(b.date));
  const dernier = tries.at(-1);
  if (!dernier || dernier.mesure.inferieurLQ || dernier.mesure.valeur === null) return null;
  const v = dernier.mesure.valeur;
  const u = dernier.mesure.unite || "mg/L";
  const raisons: string[] = [];
  const prec = tries.at(-2);
  if (prec) {
    const reference = prec.mesure.inferieurLQ ? prec.mesure.lq : prec.mesure.valeur;
    if (reference !== null && reference > 0 && v >= HAUSSE_HC_FACTEUR * reference - 1e-9) {
      raisons.push(
        prec.mesure.inferieurLQ
          ? `valeur quantifiée alors que l'analyse du ${dateLongue(prec.date)} était < LQ (${nombre(reference)} ${u})`
          : `hausse depuis ${nombre(reference)} ${u} le ${dateLongue(prec.date)} (au moins × ${nombre(HAUSSE_HC_FACTEUR)})`,
      );
    }
  }
  if (vleMgL !== null && vleMgL > 0 && v >= HAUSSE_HC_PART_VLE * vleMgL) {
    raisons.push(`au moins ${Math.round(HAUSSE_HC_PART_VLE * 100)} % de la VLE (${nombre(vleMgL)} mg/L)`);
  }
  if (raisons.length === 0) return null;
  return {
    code: "hydrocarbures",
    titre: "Hydrocarbures totaux en hausse en sortie",
    detail: `${nombre(v)} ${u} le ${dateLongue(dernier.date)} : ${raisons.join(" ; ")}.`,
  };
}

/** Texte de l'e-mail d'alerte : faits seulement, sans nom de personne ; lien vers l'écran concerné. */
export function texteAlerte(alertes: Alerte[], lien: string): { sujet: string; texte: string } {
  const sujet = alertes.length === 1 ? alertes[0].titre : `${alertes.length} alertes d'exploitation`;
  const corps = alertes.map((a) => `• ${a.titre}\n  ${a.detail}`).join("\n\n");
  return { sujet, texte: `${corps}\n\nDétail dans l'application : ${lien}` };
}

export type DernierNiveau = { date: string; heure: string; valeur: number; seuil: number | null; atteint: boolean };

/** Derniers relevés du décanteur (boues) et du séparateur (hydrocarbures), comparés au seuil de vidange. */
export function etatDecanteur(
  releves: { date: string; heure: string; bouesDecanteur: number | null; hcSeparateur: number | null }[],
  seuils: SeuilsVidange,
): { boues: DernierNiveau | null; separateur: DernierNiveau | null } {
  const tries = [...releves].sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure));
  const dernier = (cle: "bouesDecanteur" | "hcSeparateur", seuil: number | null): DernierNiveau | null => {
    const r = tries.filter((x) => x[cle] !== null).at(-1);
    if (!r) return null;
    const valeur = r[cle] as number;
    return { date: r.date, heure: r.heure, valeur, seuil, atteint: seuil !== null && valeur >= seuil };
  };
  return { boues: dernier("bouesDecanteur", seuils.seuilBouesCm), separateur: dernier("hcSeparateur", seuils.seuilHcSeparateurCm) };
}
