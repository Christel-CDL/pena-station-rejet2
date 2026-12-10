// Alertes d'exploitation (demande de Christel Lacome du 09/12/2026). Module pur, testé.
// - Saisie terrain : pH de sortie hors plage, ou voyant boues / hydrocarbures du coffret d'alarme du décanteur
//   lamellaire au rouge → e-mail aux comptes administratrice et pilotage ; l'entretien est en plus inscrit au
//   journal (« Vidange », statut « Ouvert ») pour que la demande au vidangeur soit faite.
//   Il n'existe pas de seuil de vidange chiffré : seul compte l'état du voyant, relevé au passage
//   (décision du 10/12/2026, rapport de constats CS26-016 des 09 et 10/12/2026).
// - Analyses : hydrocarbures totaux en sortie à 70 % de la VLE ou plus (règle du 09/12/2026).
// L'application ne contacte pas le vidangeur elle-même : elle prévient ceux qui passent la commande.
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { accesActif } from "@/lib/auth/acces";
import type { Mesure } from "@/lib/conformite/regles";
import type { NouvelEvenement } from "@/lib/exploitation";
import { dateLongue, nombre } from "@/lib/format";
import { PH_MAX, PH_MIN, type EtatVoyant, type Saisie } from "@/lib/saisie-regles";

/** Prestataire vidangeur actuel (décanteur lamellaire et séparateur d'hydrocarbures intégré). */
export const PRESTATAIRE_VIDANGE = "SANEO";

export type Alerte = { code: "ph" | "boues" | "separateur" | "hydrocarbures" | "vle" | "depot"; titre: string; detail: string };

/** Rappel commun : un voyant rouge peut aussi signaler une sonde hors d'eau (notice Labkotec idSET-34, § 7.1). */
const CAUSE_ROUGE = "niveau haut atteint, ou sonde hors d'eau : à vérifier sur place";

/** Alertes d'une saisie terrain. Un voyant non relevé ne déclenche rien (jamais supposé vert ni rouge). */
export function alertesSaisie(s: Saisie): Alerte[] {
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
  if (s.voyants.voyantBoues === "Rouge") {
    alertes.push({
      code: "boues",
      titre: "Décanteur lamellaire : voyant boues au rouge, entretien à demander",
      detail: `Voyant boues du coffret d'alarme au rouge le ${quand} (${CAUSE_ROUGE}).`,
    });
  }
  if (s.voyants.voyantHc === "Rouge") {
    alertes.push({
      code: "separateur",
      titre: "Séparateur d'hydrocarbures : voyant hydrocarbures au rouge, entretien à demander",
      detail: `Voyant hydrocarbures du coffret d'alarme au rouge le ${quand} (${CAUSE_ROUGE}).`,
    });
  }
  return alertes;
}

/** Une seule demande d'entretien au journal pour le décanteur et son séparateur intégré. */
export function evenementVidange(s: Saisie, alertes: Alerte[], organisme: string | null): NouvelEvenement | null {
  const v = alertes.filter((a) => a.code === "boues" || a.code === "separateur");
  if (v.length === 0) return null;
  return {
    date: s.date,
    titre: `Voyant d'alarme au rouge : demande d'entretien au prestataire vidangeur (${PRESTATAIRE_VIDANGE})`,
    type: "Vidange",
    statut: "Ouvert",
    description: [...v.map((a) => a.detail), `Demande d'intervention à adresser à ${PRESTATAIRE_VIDANGE} ; passer l'événement à « Résolu » une fois l'entretien fait et le voyant revenu au vert (date, bordereau).`].join(" "),
    incidence: "Risque d'entraînement de boues ou d'hydrocarbures vers la filière de finition si l'entretien tarde.",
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

// Hydrocarbures totaux en sortie : alerte dès que la dernière analyse atteint 70 % de la VLE en concentration
// (règle fixée par Christel Lacome le 09/12/2026).
export const ALERTE_HC_PART_VLE = 0.7;

export type PointHc = { date: string; mesure: Mesure };

/**
 * Dernière analyse de sortie comparée à 70 % de la VLE du référentiel affiché. Une valeur < LQ ne
 * déclenche rien (elle n'est jamais lue comme 0, mais sa LQ n'est pas une mesure). Sans VLE : rien.
 */
export function alerteHydrocarbures(points: PointHc[], vleMgL: number | null): Alerte | null {
  if (vleMgL === null || vleMgL <= 0) return null;
  const tries = [...points].filter((p) => p.mesure.valeur !== null || p.mesure.lq !== null).sort((a, b) => a.date.localeCompare(b.date));
  const dernier = tries.at(-1);
  if (!dernier || dernier.mesure.inferieurLQ || dernier.mesure.valeur === null) return null;
  const v = dernier.mesure.valeur;
  if (v < ALERTE_HC_PART_VLE * vleMgL - 1e-9) return null;
  const u = dernier.mesure.unite || "mg/L";
  return {
    code: "hydrocarbures",
    titre: "Hydrocarbures totaux en sortie proches de la VLE",
    detail: `${nombre(v)} ${u} le ${dateLongue(dernier.date)}, soit ${Math.round((v / vleMgL) * 100)} % de la VLE (${nombre(vleMgL)} mg/L ; seuil d'alerte : ${Math.round(ALERTE_HC_PART_VLE * 100)} %).`,
  };
}

/** Texte de l'e-mail d'alerte : faits seulement, sans nom de personne ; lien vers l'écran concerné. */
export function texteAlerte(alertes: Alerte[], lien: string): { sujet: string; texte: string } {
  const sujet = alertes.length === 1 ? alertes[0].titre : `${alertes.length} alertes d'exploitation`;
  const corps = alertes.map((a) => `• ${a.titre}\n  ${a.detail}`).join("\n\n");
  return { sujet, texte: `${corps}\n\nDétail dans l'application : ${lien}` };
}

export type DernierVoyant = { date: string; heure: string; etat: EtatVoyant };

/** Dernier état relevé de chaque voyant du coffret d'alarme (les relevés « non relevé » sont ignorés). */
export function etatDecanteur(
  releves: { date: string; heure: string; voyantBoues: EtatVoyant | null; voyantHc: EtatVoyant | null }[],
): { boues: DernierVoyant | null; separateur: DernierVoyant | null } {
  const tries = [...releves].sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure));
  const dernier = (cle: "voyantBoues" | "voyantHc"): DernierVoyant | null => {
    const r = tries.filter((x) => x[cle] !== null).at(-1);
    return r ? { date: r.date, heure: r.heure, etat: r[cle] as EtatVoyant } : null;
  };
  return { boues: dernier("voyantBoues"), separateur: dernier("voyantHc") };
}
