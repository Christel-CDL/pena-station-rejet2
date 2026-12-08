"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lirePassages } from "@/lib/airtable/passages";
import { enregistrerSaisie, lireIndexReleves } from "@/lib/airtable/releves";
import { maintenantParis } from "@/lib/passages-regles";
import { CLES_MESURES, alertesTerrain, passagesOuverts, validerSaisie, type Erreur } from "@/lib/saisie-regles";

export type EtatSaisie = {
  statut: "repos" | "ok" | "erreur";
  message?: string;
  erreurs?: Erreur[];
  alertes?: string[];
  valeurs?: Record<string, string>; // pour ne rien perdre de la saisie en cas d'erreur
  envoi?: number; // change à chaque réponse : le formulaire reprend les valeurs renvoyées, ou se vide après réussite
};

const CHAMPS = ["date", "heure", "etat", "passage", "motif", "echantillons", "refEchantillons", "observations", ...CLES_MESURES];

/** Enregistrer une saisie terrain. Droits revérifiés ici, jamais seulement masqués dans l'interface. */
export async function enregistrerPassage(_prec: EtatSaisie, formData: FormData): Promise<EtatSaisie> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "saisir_passage")) {
    return { statut: "erreur", message: "Vous n'avez pas le droit d'enregistrer une saisie terrain." };
  }
  const brut = Object.fromEntries(CHAMPS.map((k) => [k, String(formData.get(k) ?? "")]));
  let passageMisAJour: boolean;
  let alertes: string[];
  try {
    const aujourdhui = maintenantParis().date;
    const [passages, releves] = await Promise.all([lirePassages(), lireIndexReleves()]);
    const ouverts = passagesOuverts(passages, aujourdhui, utilisateur.id, can(utilisateur.role, "corriger_saisie"));
    const v = validerSaisie(brut, { aujourdhui, ouverts, releves });
    if (!v.ok) return { statut: "erreur", message: "La saisie n'est pas enregistrée : corrigez les points signalés.", erreurs: v.erreurs, valeurs: brut, envoi: Date.now() };
    alertes = alertesTerrain(v.valeur.mesures.phSortie, v.valeur.etat);
    ({ passageMisAJour } = await enregistrerSaisie(v.valeur, utilisateur));
    console.info("[saisie] relevé enregistré");
  } catch (e) {
    console.error("[saisie] enregistrement impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Vos valeurs sont conservées : réessayez dans quelques minutes.", valeurs: brut, envoi: Date.now() };
  }
  refresh();
  return {
    statut: "ok",
    message: passageMisAJour
      ? "Saisie enregistrée. Le passage est marqué « Réalisé »."
      : "Saisie enregistrée, mais le passage n'a pas pu être marqué « Réalisé ». Prévenez l'administratrice.",
    alertes,
    envoi: Date.now(),
  };
}
