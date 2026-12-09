"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { creerCompte, lireComptes, modifierCompte } from "@/lib/airtable/comptes";
import { sendInvitationEmail } from "@/lib/auth/mailer";
import { ligneCreation, ligneModification, validerModification, validerNouveauCompte, type Erreur } from "@/lib/comptes";
import { maintenantParis } from "@/lib/passages-regles";

export type EtatCompte = { statut: "repos" | "ok" | "erreur"; message?: string; erreurs?: Erreur[]; valeurs?: Record<string, string>; envoi?: number };

const refus = (): EtatCompte => ({ statut: "erreur", message: "Seule l'administratrice gère les comptes.", envoi: Date.now() });

/** Création d'un compte (droit gerer_comptes revérifié ici), puis invitation par e-mail si demandée. */
export async function ajouterCompte(_prec: EtatCompte, formData: FormData): Promise<EtatCompte> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "gerer_comptes")) return refus();
  const brut = Object.fromEntries(["nom", "email", "organisation", "role", "finAcces", "inviter"].map((k) => [k, String(formData.get(k) ?? "")]));
  const aujourdhui = maintenantParis().date;
  try {
    const { comptes } = await lireComptes();
    const v = validerNouveauCompte(brut, { aujourdhui, existants: comptes });
    if (!v.ok) return { statut: "erreur", message: "Le compte n'a pas été créé.", erreurs: v.erreurs, valeurs: brut, envoi: Date.now() };
    await creerCompte(v.valeur, ligneCreation(aujourdhui, u.nom, v.valeur));
    console.info("[comptes] compte créé");
    refresh();
    if (!v.valeur.inviter) return { statut: "ok", message: "Compte créé. Aucune invitation envoyée : la personne peut demander son lien sur la page de connexion.", envoi: Date.now() };
    try {
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      const r = await sendInvitationEmail(v.valeur.email, `${baseUrl}/login`);
      console.info(`[comptes] invitation : ${r.accepte} acceptée(s), ${r.refuse} refusée(s)`);
      if (r.refuse > 0 || r.accepte === 0) return { statut: "ok", message: "Compte créé, mais l'invitation a été refusée par le serveur de messagerie : vérifiez l'adresse.", envoi: Date.now() };
    } catch (e) {
      const m = e instanceof Error ? e.name : "erreur inconnue";
      console.error("[comptes] invitation impossible :", m);
      return { statut: "ok", message: "Compte créé, mais l'invitation n'a pas pu être envoyée. La personne peut demander son lien sur la page de connexion.", envoi: Date.now() };
    }
    return { statut: "ok", message: "Compte créé et invitation envoyée.", envoi: Date.now() };
  } catch (e) {
    console.error("[comptes] création impossible :", e instanceof Error ? e.name : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs: brut, envoi: Date.now() };
  }
}

/** Modification (nom, organisation, rôle, statut, fin d'accès), tracée dans l'historique du compte. */
export async function changerCompte(_prec: EtatCompte, formData: FormData): Promise<EtatCompte> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "gerer_comptes")) return refus();
  const id = String(formData.get("id") ?? "");
  const brut = Object.fromEntries(["nom", "organisation", "role", "statut", "finAcces"].map((k) => [k, String(formData.get(k) ?? "")]));
  const aujourdhui = maintenantParis().date;
  try {
    const avant = (await lireComptes()).comptes.find((c) => c.id === id);
    if (!avant) return { statut: "erreur", message: "Compte introuvable.", valeurs: brut, envoi: Date.now() };
    const v = validerModification(brut, avant, { aujourdhui, moiId: u.id });
    if (!v.ok) return { statut: "erreur", message: "La modification n'a pas été enregistrée.", erreurs: v.erreurs, valeurs: brut, envoi: Date.now() };
    await modifierCompte(avant, v.valeur, ligneModification(aujourdhui, u.nom, v.changements));
    console.info("[comptes] compte modifié");
  } catch (e) {
    console.error("[comptes] modification impossible :", e instanceof Error ? e.name : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs: brut, envoi: Date.now() };
  }
  refresh();
  return { statut: "ok", message: "Modification enregistrée. Elle s'applique dès la prochaine page ouverte par la personne.", envoi: Date.now() };
}
