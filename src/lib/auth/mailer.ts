import "server-only";
import nodemailer from "nodemailer";
import { SOUS_TITRE_APP, TITRE_APP } from "@/lib/app";

function echapperHtml(valeur: string): string {
  return valeur.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("Configuration SMTP incomplète (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS requis).");
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

/** Renvoie le nombre de destinataires acceptés et refusés par le serveur SMTP (sans les adresses). */
export async function sendMagicLinkEmail(to: string, loginUrl: string): Promise<{ accepte: number; refuse: number }> {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const info = await getTransport().sendMail({
    from,
    to,
    subject: `Votre lien de connexion — ${TITRE_APP}`,
    text: `Bonjour,\n\nVoici votre lien de connexion à l'application ${TITRE_APP} (valable 15 minutes) :\n${loginUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`,
    // Même structure que l'e-mail de pena-suivi-app (texte + HTML), qui est bien remis par Microsoft 365.
    html: `
      <p>Bonjour,</p>
      <p>Voici votre lien de connexion à l'application ${TITRE_APP} (valable 15 minutes) :</p>
      <p><a href="${echapperHtml(loginUrl)}">${echapperHtml(loginUrl)}</a></p>
      <p style="color:#666;font-size:13px">Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>
    `,
  });
  return { accepte: info.accepted.length, refuse: info.rejected.length };
}

/** Invitation d'un nouveau compte : lien vers la page de connexion (pas de jeton : il expirerait en 15 minutes). */
export async function sendInvitationEmail(to: string, loginPageUrl: string): Promise<{ accepte: number; refuse: number }> {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const info = await getTransport().sendMail({
    from,
    to,
    subject: `Accès à l'application ${TITRE_APP}`,
    text: `Bonjour,\n\nUn accès à l'application ${TITRE_APP} (${SOUS_TITRE_APP}) vient de vous être ouvert.\n\nPour vous connecter, ouvrez la page suivante et saisissez cette adresse e-mail : vous recevrez un lien de connexion, sans mot de passe.\n${loginPageUrl}\n\nSi vous ne vous attendiez pas à ce message, ignorez-le.`,
    html: `
      <p>Bonjour,</p>
      <p>Un accès à l'application ${TITRE_APP} (${SOUS_TITRE_APP}) vient de vous être ouvert.</p>
      <p>Pour vous connecter, ouvrez la page suivante et saisissez cette adresse e-mail : vous recevrez un lien de connexion, sans mot de passe.</p>
      <p><a href="${echapperHtml(loginPageUrl)}">${echapperHtml(loginPageUrl)}</a></p>
      <p style="color:#666;font-size:13px">Si vous ne vous attendiez pas à ce message, ignorez-le.</p>
    `,
  });
  return { accepte: info.accepted.length, refuse: info.rejected.length };
}

/** Compte suspendu ou accès arrivé à échéance : pas de lien, renvoi vers l'administratrice (aucun nom ni coordonnée en dur). */
export async function sendAccesFermeEmail(to: string, loginPageUrl: string): Promise<{ accepte: number; refuse: number }> {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const info = await getTransport().sendMail({
    from,
    to,
    subject: `Accès suspendu — ${TITRE_APP}`,
    text: `Bonjour,\n\nUne demande de connexion à l'application ${TITRE_APP} a été faite avec cette adresse. Votre accès est actuellement suspendu ou arrivé à échéance : aucun lien de connexion n'a été envoyé.\n\nPour le rétablir, rapprochez-vous de l'administratrice de l'application.\n\nPage de connexion : ${loginPageUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`,
    html: `
      <p>Bonjour,</p>
      <p>Une demande de connexion à l'application ${TITRE_APP} a été faite avec cette adresse. Votre accès est actuellement <strong>suspendu ou arrivé à échéance</strong> : aucun lien de connexion n'a été envoyé.</p>
      <p>Pour le rétablir, rapprochez-vous de l'administratrice de l'application.</p>
      <p>Page de connexion : <a href="${echapperHtml(loginPageUrl)}">${echapperHtml(loginPageUrl)}</a></p>
      <p style="color:#666;font-size:13px">Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>
    `,
  });
  return { accepte: info.accepted.length, refuse: info.rejected.length };
}

/**
 * Alerte d'exploitation aux comptes administratrice et pilotage. Destinataires en copie cachée :
 * aucune adresse n'est montrée aux autres destinataires.
 */
export async function sendAlerteEmail(destinataires: string[], sujet: string, texte: string, prefixe = "Alerte"): Promise<{ accepte: number; refuse: number }> {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const info = await getTransport().sendMail({
    from,
    to: from,
    bcc: destinataires,
    subject: `[${prefixe}] ${sujet} — ${TITRE_APP}`,
    text: `Bonjour,\n\n${texte}\n\nMessage automatique de l'application ${TITRE_APP} (${SOUS_TITRE_APP}).`,
    html: `
      <p>Bonjour,</p>
      ${texte.split("\n\n").map((p) => `<p>${echapperHtml(p).replace(/\n/g, "<br>")}</p>`).join("")}
      <p style="color:#666;font-size:13px">Message automatique de l'application ${TITRE_APP} (${SOUS_TITRE_APP}).</p>
    `,
  });
  return { accepte: info.accepted.length, refuse: info.rejected.length };
}
