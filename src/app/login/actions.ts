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
  try {
    const user = await findUtilisateurByEmail(email);
    if (user && user.actif) {
      const token = await createMagicLinkToken(user.email);
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      await sendMagicLinkEmail(user.email, `${baseUrl}/api/auth/callback?token=${encodeURIComponent(token)}`);
    }
  } catch (err) {
    // Journal sans donnée personnelle : seulement le type d'erreur.
    console.error("Échec d'envoi du lien magique :", err instanceof Error ? err.name : "inconnu");
    return { status: "error", message: "Une erreur est survenue. Réessayez dans un instant." };
  }
  return {
    status: "sent",
    message: "Si cette adresse est autorisée, un lien de connexion vient de vous être envoyé (valable 15 minutes).",
  };
}
