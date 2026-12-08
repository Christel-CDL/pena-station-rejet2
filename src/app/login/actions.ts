"use server";

import { findUtilisateurByEmail } from "@/lib/airtable/utilisateurs";
import { createMagicLinkToken } from "@/lib/auth/magic-link";
import { sendMagicLinkEmail } from "@/lib/auth/mailer";

export type EtatLien = { status: "idle" | "sent" | "error"; message?: string };

/**
 * Envoie le lien magique si l'adresse correspond à un compte actif. Le message
 * de succès est toujours le même, connue ou non, pour ne pas révéler qui a accès.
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
    if (user && user.actif) {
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
    message: "Si cette adresse est autorisée, un lien de connexion vient de vous être envoyé (valable 15 minutes).",
  };
}
