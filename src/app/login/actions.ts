"use server";

import { findUtilisateurByEmail } from "@/lib/airtable/utilisateurs";
import { createMagicLinkToken } from "@/lib/auth/magic-link";
import { sendAccesFermeEmail, sendMagicLinkEmail } from "@/lib/auth/mailer";
import { accesActif } from "@/lib/auth/acces";

export type EtatLien = { status: "idle" | "sent" | "error"; message?: string };

/**
 * Envoie le lien magique si l'adresse correspond à un compte actif. Le message
 * de succès est toujours le même, connue ou non, pour ne pas révéler qui a accès.
 * Compte suspendu ou date de fin d'accès dépassée : pas de lien, mais un e-mail
 * l'invitant à se rapprocher de l'administratrice (envoyé à l'adresse du compte
 * seulement, donc rien n'est révélé à l'écran).
 */
export async function demanderLienConnexion(_prev: EtatLien, formData: FormData): Promise<EtatLien> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { status: "error", message: "Merci de saisir une adresse e-mail valide." };
  }
  // Traces de diagnostic sans donnée personnelle : ni adresse, ni nom, ni contenu de réponse.
  console.info("[connexion] demande de lien reçue");
  try {
    const user = await findUtilisateurByEmail(email);
    console.info(`[connexion] compte reconnu : ${user ? "oui" : "non"}${user && !user.actif ? " (inactif)" : ""}`);
    const ouvert = !!user && user.actif && accesActif(user.finAcces);
    if (user && !ouvert) {
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      const resultat = await sendAccesFermeEmail(user.email, `${baseUrl}/login`);
      console.info(`[connexion] accès fermé, SMTP : ${resultat.accepte} acceptée(s), ${resultat.refuse} refusée(s)`);
    }
    if (user && ouvert) {
      const token = await createMagicLinkToken(user.email);
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      const resultat = await sendMagicLinkEmail(user.email, `${baseUrl}/api/auth/callback?token=${encodeURIComponent(token)}`);
      console.info(`[connexion] SMTP : ${resultat.accepte} acceptée(s), ${resultat.refuse} refusée(s)`);
    }
  } catch (err) {
    // Journal sans donnée personnelle : type et message d'erreur technique uniquement.
    const message = err instanceof Error ? `${err.name} : ${err.message}` : "inconnu";
    console.error("[connexion] échec :", message.replace(/[^\s@]+@[^\s@]+/g, "[adresse]"));
    return { status: "error", message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  return {
    status: "sent",
    message:
      "Si cette adresse est autorisée, un lien de connexion vient de vous être envoyé (valable 15 minutes). Si votre accès est suspendu ou arrivé à échéance, vous recevrez à la place un e-mail vous invitant à vous rapprocher de l'administratrice de l'application.",
  };
}
