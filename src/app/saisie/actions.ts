"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lirePassages } from "@/lib/airtable/passages";
import { enregistrerSaisie, lireIndexReleves } from "@/lib/airtable/releves";
import { listerUtilisateurs, type Utilisateur } from "@/lib/airtable/utilisateurs";
import { ajouterEvenement } from "@/lib/airtable/exploitation";
import { proposerAuSuivi } from "@/lib/airtable/suivi";
import { aRemonterAuSuivi, evenementsDeSaisie } from "@/lib/journal-auto";
import { lireParametresBassin } from "@/lib/airtable/parametres-bassin";
import { valeursBassin } from "@/lib/parametres-bassin";
import { alertesSaisie, destinatairesAlertes, evenementVidange, texteAlerte, type Alerte } from "@/lib/alertes";
import { sendAlerteEmail } from "@/lib/auth/mailer";
import { intervenantsPossibles, maintenantParis } from "@/lib/passages-regles";
import {
  CLES_MESURES,
  alertesTerrain,
  etatPrecedent,
  organismeDepuis,
  passagesSaisissables,
  validerSaisie,
  type Erreur,
  type Saisie,
} from "@/lib/saisie-regles";

export type EtatSaisie = {
  statut: "repos" | "ok" | "erreur";
  message?: string;
  erreurs?: Erreur[];
  alertes?: string[];
  journal?: string[]; // événements ajoutés automatiquement au journal
  valeurs?: Record<string, string>; // pour ne rien perdre de la saisie en cas d'erreur
  envoi?: number; // change à chaque réponse : le formulaire reprend les valeurs renvoyées, ou se vide après réussite
};

const CHAMPS = ["date", "heure", "etat", "passage", "motif", "intervenant", "echantillons", "refEchantillons", "observations", "panne", ...CLES_MESURES];

/**
 * Recirculation et panne : événement au journal de l'application, puis proposition à l'app de suivi PENA.
 * Le relevé est déjà enregistré : un échec ici est signalé, il n'annule rien.
 */
async function journaliser(s: Saisie, precedent: string | null, organisme: string | null, alertes: Alerte[]): Promise<string[]> {
  const notes: string[] = [];
  const vidange = evenementVidange(s, alertes, organisme);
  for (const ev of [...evenementsDeSaisie(s, precedent, organisme), ...(vidange ? [vidange] : [])]) {
    try {
      await ajouterEvenement(ev, "créé automatiquement depuis la saisie terrain");
      notes.push(`« ${ev.titre} » ajouté au journal d'exploitation.`);
    } catch (e) {
      console.error("[saisie] événement non ajouté au journal :", e instanceof Error ? e.message : "erreur inconnue");
      notes.push(`« ${ev.titre} » n'a pas pu être ajouté au journal : prévenez l'administratrice.`);
      continue;
    }
    if (!aRemonterAuSuivi(ev)) continue;
    try {
      if ((await proposerAuSuivi(ev)) === "propose") notes.push("Proposé à l'app de suivi PENA (à valider par l'administratrice).");
    } catch (e) {
      console.error("[saisie] proposition au suivi impossible :", e instanceof Error ? e.message : "erreur inconnue");
    }
  }
  return notes;
}

/** Seuils de vidange (écran Météo) ; illisibles → aucun seuil, donc aucune alerte de vidange (signalé). */
async function lireSeuils(): Promise<{ seuilBouesCm: number | null; seuilHcSeparateurCm: number | null; lus: boolean }> {
  try {
    const b = valeursBassin(await lireParametresBassin());
    return { seuilBouesCm: b.seuilBouesCm, seuilHcSeparateurCm: b.seuilHcSeparateurCm, lus: true };
  } catch (e) {
    console.error("[saisie] seuils de vidange illisibles :", e instanceof Error ? e.message : "erreur inconnue");
    return { seuilBouesCm: null, seuilHcSeparateurCm: null, lus: false };
  }
}

/** E-mail aux comptes administratrice et pilotage actifs ; aucune adresse dans les journaux, seulement des nombres. */
async function prevenir(alertes: Alerte[], utilisateurs: Utilisateur[]): Promise<string | null> {
  if (alertes.length === 0) return null;
  const destinataires = destinatairesAlertes(utilisateurs);
  if (destinataires.length === 0) return "Aucun compte administratrice ou pilotage actif à prévenir : signalez l'alerte par téléphone.";
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const { sujet, texte } = texteAlerte(alertes, `${base}/exploitation`);
  try {
    const r = await sendAlerteEmail(destinataires, sujet, texte);
    console.info(`[alerte] e-mail envoyé (${r.accepte} accepté(s), ${r.refuse} refusé(s))`);
    return "L'administratrice et le pilotage ont été prévenus par e-mail.";
  } catch (e) {
    console.error("[alerte] e-mail non envoyé :", e instanceof Error ? e.name : "erreur inconnue");
    return "L'alerte n'a pas pu être envoyée par e-mail : prévenez l'administratrice.";
  }
}

/** Enregistrer une saisie terrain. Droits revérifiés ici, jamais seulement masqués dans l'interface. */
export async function enregistrerPassage(_prec: EtatSaisie, formData: FormData): Promise<EtatSaisie> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "saisir_passage")) {
    return { statut: "erreur", message: "Vous n'avez pas le droit d'enregistrer une saisie terrain." };
  }
  const brut = Object.fromEntries(CHAMPS.map((k) => [k, String(formData.get(k) ?? "")]));
  const pourAutrui = utilisateur.role === "pilotage";
  let passageMisAJour: boolean;
  let alertes: string[];
  let saisie: Saisie;
  let precedent: string | null;
  let intervenant: Utilisateur | null = null;
  let utilisateurs: Utilisateur[] = [];
  try {
    const aujourdhui = maintenantParis().date;
    const [passages, releves, comptes] = await Promise.all([lirePassages(), lireIndexReleves(), listerUtilisateurs()]);
    utilisateurs = comptes;
    const ouverts = passagesSaisissables(passages, aujourdhui, utilisateur, can(utilisateur.role, "corriger_saisie"));
    const autorises = intervenantsPossibles(utilisateurs).filter((u) => u.role === "prestataire");
    const v = validerSaisie(brut, { aujourdhui, ouverts, releves, ...(pourAutrui ? { pourAutrui: { intervenantIds: autorises.map((u) => u.id) } } : {}) });
    if (!v.ok) return { statut: "erreur", message: "La saisie n'est pas enregistrée : corrigez les points signalés.", erreurs: v.erreurs, valeurs: brut, envoi: Date.now() };
    saisie = v.valeur;
    if (pourAutrui) {
      intervenant = utilisateurs.find((u) => u.id === saisie.intervenantId) ?? null;
      if (!intervenant) return { statut: "erreur", message: "Intervenant introuvable : la saisie n'est pas enregistrée.", valeurs: brut, envoi: Date.now() };
    }
    precedent = etatPrecedent(releves, saisie.date, saisie.heure);
    alertes = alertesTerrain(saisie.mesures.phSortie, saisie.etat);
    ({ passageMisAJour } = await enregistrerSaisie(saisie, utilisateur, intervenant));
    console.info("[saisie] relevé enregistré");
  } catch (e) {
    console.error("[saisie] enregistrement impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Vos valeurs sont conservées : réessayez dans quelques minutes.", valeurs: brut, envoi: Date.now() };
  }
  const seuils = await lireSeuils();
  const aPrevenir = alertesSaisie(saisie, seuils);
  const journal = await journaliser(saisie, precedent, organismeDepuis((intervenant ?? utilisateur).organisation), aPrevenir);
  const envoi = await prevenir(aPrevenir, utilisateurs);
  if (envoi) journal.push(envoi);
  if (!seuils.lus && (saisie.mesures.bouesDecanteur !== undefined || saisie.mesures.hcSeparateur !== undefined)) {
    journal.push("Seuils de vidange illisibles : le niveau du décanteur n'a pas pu être contrôlé. Prévenez l'administratrice.");
  }
  alertes.push(...aPrevenir.filter((a) => a.code !== "ph").map((a) => `${a.titre}. ${a.detail}`));
  refresh();
  return {
    statut: "ok",
    message: passageMisAJour
      ? "Saisie enregistrée. Le passage est marqué « Réalisé »."
      : "Saisie enregistrée, mais le passage n'a pas pu être marqué « Réalisé ». Prévenez l'administratrice.",
    alertes,
    journal,
    envoi: Date.now(),
  };
}
