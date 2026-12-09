import "server-only";
import type { Utilisateur } from "@/lib/airtable/utilisateurs-regles";
import { destinatairesAlertes, texteAlerte, type Alerte } from "@/lib/alertes";
import { sendAlerteEmail } from "@/lib/auth/mailer";
import { accesActif } from "@/lib/auth/acces";

/**
 * E-mail d'alerte aux comptes administratrice et pilotage actifs (relus dans Airtable par l'appelant).
 * Renvoie le message à afficher, ou null s'il n'y a rien à envoyer. Aucune adresse dans les journaux.
 */
export async function prevenirParEmail(alertes: Alerte[], utilisateurs: Utilisateur[], ecran: string): Promise<string | null> {
  if (alertes.length === 0) return null;
  const destinataires = destinatairesAlertes(utilisateurs);
  if (destinataires.length === 0) return "Aucun compte administratrice ou pilotage actif à prévenir : signalez l'alerte par téléphone.";
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const { sujet, texte } = texteAlerte(alertes, `${base}${ecran}`);
  try {
    const r = await sendAlerteEmail(destinataires, sujet, texte);
    console.info(`[alerte] e-mail envoyé (${r.accepte} accepté(s), ${r.refuse} refusé(s))`);
    return "L'administratrice et le pilotage ont été prévenus par e-mail.";
  } catch (e) {
    console.error("[alerte] e-mail non envoyé :", e instanceof Error ? e.name : "erreur inconnue");
    return "L'alerte n'a pas pu être envoyée par e-mail : prévenez l'administratrice.";
  }
}

/**
 * Message du circuit des situations (onglet Contrat) aux comptes actifs choisis par l'appelant
 * (relus dans Airtable). Renvoie le texte à afficher. Aucune adresse dans les journaux.
 */
export async function prevenirContrat(
  utilisateurs: Utilisateur[],
  garder: (u: Utilisateur) => boolean,
  qui: string,
  sujet: string,
  detail: string,
): Promise<{ texte: string; code: "envoye" | "aucun" | "echec" }> {
  const maintenant = new Date();
  const destinataires = [...new Set(utilisateurs.filter((u) => u.actif && accesActif(u.finAcces, maintenant) && u.email && garder(u)).map((u) => u.email))];
  if (destinataires.length === 0) return { texte: `Aucun compte actif à prévenir (${qui}) : signalez-le directement.`, code: "aucun" };
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  try {
    const r = await sendAlerteEmail(destinataires, sujet, `${detail}\n\nDétail dans l'application : ${base}/contrat`, "Contrat");
    console.info(`[contrat] e-mail envoyé (${r.accepte} accepté(s), ${r.refuse} refusé(s))`);
    return { texte: `${qui} prévenu(e)s par e-mail.`, code: "envoye" };
  } catch (e) {
    console.error("[contrat] e-mail non envoyé :", e instanceof Error ? e.name : "erreur inconnue");
    return { texte: `L'e-mail n'a pas pu être envoyé : prévenez ${qui} directement.`, code: "echec" };
  }
}
