// Événements tirés automatiquement des saisies terrain, et proposition à l'app de suivi PENA.
// Règles pures, testées (décision de Christel Lacome du 08/12/2026) :
// - recirculations et pannes figurent d'abord au journal d'exploitation de cette application ;
// - elles sont ensuite proposées à l'app de suivi du dossier ICPE, dans sa file « Entrées à valider » :
//   rien n'est publié dans son journal sans validation de l'administratrice.
import type { NouvelEvenement } from "@/lib/exploitation";
import { texteCompteRendu, type Saisie } from "@/lib/saisie-regles";
import { dateLongue, nombre } from "@/lib/format";

/** Organisme du relevé, tel qu'il figure dans Airtable (« SOLREM », « PENA Métaux »…), ou null. */
type Organisme = string | null;

/** Résumé du relevé pour le journal : état du rejet et valeurs relevées, sans nom de personne. */
export function resumeReleve(s: Saisie): string {
  const m = s.mesures;
  const voyant = (v: string | null) => (v ? v.toLowerCase() : "non relevé");
  return [
    `Relevé de ${s.heure} : ${s.etat.toLowerCase()}`,
    m.index !== undefined ? `index compteur ${nombre(m.index)} m³` : "",
    m.debit !== undefined ? `débit instantané ${nombre(m.debit)} m³/h` : "",
    m.hauteur !== undefined ? `hauteur d'eau du bassin ${nombre(m.hauteur)} cm` : "",
    m.phSortie !== undefined ? `pH sortie ${nombre(m.phSortie)}` : "",
    m.pluie !== undefined ? `pluviomètre ${nombre(m.pluie)} mm` : "",
    `voyants du décanteur : boues ${voyant(s.voyants.voyantBoues)}, hydrocarbures ${voyant(s.voyants.voyantHc)}`,
    s.echantillons ? `échantillons envoyés au laboratoire${s.refEchantillons ? ` (${s.refEchantillons})` : ""}` : "",
  ].filter(Boolean).join(" ; ") + ".";
}

/**
 * Événements du journal déduits d'une saisie : le passage lui-même avec son compte rendu (depuis le 17/12/2026),
 * le passage en recirculation (si le relevé précédent n'était pas déjà en recirculation) et la panne signalée.
 */
export function evenementsDeSaisie(s: Saisie, etatPrecedent: string | null, organisme: Organisme): NouvelEvenement[] {
  const source = `Saisie terrain du ${dateLongue(s.date)} à ${s.heure}${organisme ? ` (${organisme})` : ""}`;
  const presenceSolrem = organisme === "SOLREM";
  const evenements: NouvelEvenement[] = [
    {
      date: s.date,
      titre: organisme ? `Passage ${organisme}` : "Passage",
      type: "Passage",
      statut: "Pour information",
      description: [texteCompteRendu(s.actions, s.compteRendu), resumeReleve(s), s.observations ? `Observations : ${s.observations}` : ""].filter(Boolean).join("\n"),
      incidence: "",
      source,
      presenceSolrem,
    },
  ];
  if (s.etat === "Recirculation" && etatPrecedent !== "Recirculation") {
    const ph = s.mesures.phSortie;
    evenements.push({
      date: s.date,
      titre: "Passage en recirculation",
      type: "Recirculation",
      statut: "Pour information",
      description: [
        `Recirculation constatée au passage du ${dateLongue(s.date)} à ${s.heure}${etatPrecedent ? ` (état précédent : ${etatPrecedent.toLowerCase()})` : ""}.`,
        ph !== undefined ? `pH sortie : ${nombre(ph)}.` : "",
        s.observations ? `Observations : ${s.observations}` : "",
      ].filter(Boolean).join(" "),
      incidence: "Pas de rejet au milieu pendant la recirculation.",
      source,
      presenceSolrem,
    });
  }
  if (s.panne) {
    evenements.push({
      date: s.date,
      titre: "Panne ou anomalie signalée au passage",
      type: "Incident",
      statut: "Ouvert",
      description: s.observations,
      incidence: "",
      source,
      presenceSolrem,
    });
  }
  return evenements;
}

/**
 * Remontent à l'app de suivi : les incidents (pannes), les passages en recirculation et, depuis le 10/12/2026,
 * les demandes d'entretien du décanteur (voyant d'alarme au rouge, type « Vidange »).
 */
export function aRemonterAuSuivi(ev: Pick<NouvelEvenement, "type" | "titre">): boolean {
  return ev.type === "Incident" || ev.type === "Recirculation" || ev.type === "Vidange";
}

// App de suivi PENA, base app6sehe4hMHO1NXe (docs/SOLREM_acces_donnees.md § 6), table ENTRÉES À VALIDER.
export const SUIVI = {
  BASE_ID: "app6sehe4hMHO1NXe",
  TABLE_ENTREES: "tblHiNsXnONUGUUVK",
  TACHE_SOLREM: "recKdQLQpAvUQZlJv", // sujet « Mise en place station de traitement SOLREM »
  CHAMPS: {
    DATE: "fldqeMY0gbHHQlSUN",
    EXPEDITEUR: "fldklS9cEhGVgWw4l",
    RESUME: "fldJw5tHYusRtj3fr",
    TACHE: "fldRlvjCTO6uM9VxL",
    STATUT: "fldXhYl1ENEzAxteW",
    LIEN: "fldW7IXN7BTRYwkFF",
    ORIGINE: "fldmoc83Alt9qrjEn",
  },
} as const;

/**
 * Champs de l'entrée proposée à l'app de suivi. Pas de nom de personne : l'organisme seulement
 * (la source du journal ne cite que l'organisme). Lien vers l'écran Exploitation, aucun fichier.
 */
export function entreeSuivi(ev: NouvelEvenement, appUrl: string | undefined): Record<string, unknown> {
  const resume = [
    `[Station du rejet 2] ${ev.titre} – ${dateLongue(ev.date)} (${ev.type.toLowerCase()}, ${ev.statut.toLowerCase()}).`,
    ev.description,
    ev.incidence ? `Incidence : ${ev.incidence}` : "",
    `Source : ${ev.source}.`,
  ].filter(Boolean).join("\n").slice(0, 3000);
  const C = SUIVI.CHAMPS;
  return {
    [C.DATE]: `${ev.date}T12:00:00.000Z`,
    [C.EXPEDITEUR]: "Application station du rejet 2",
    [C.RESUME]: resume,
    [C.TACHE]: [SUIVI.TACHE_SOLREM],
    [C.STATUT]: "À valider",
    [C.ORIGINE]: "Autre",
    ...(appUrl ? { [C.LIEN]: `${appUrl.replace(/\/$/, "")}/exploitation` } : {}),
  };
}
