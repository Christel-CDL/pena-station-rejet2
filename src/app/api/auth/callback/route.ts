import { NextRequest, NextResponse } from "next/server";
import { findUtilisateurByEmail } from "@/lib/airtable/utilisateurs";
import { verifyMagicLinkToken } from "@/lib/auth/magic-link";
import { accesActif } from "@/lib/auth/acces";
import { creerJetonSession, DUREE_SESSION_SECONDES, NOM_COOKIE_SESSION, optionsCookieSession } from "@/lib/auth/session";

// Retour du lien magique : vérifie le jeton, relit le compte, pose le cookie de session.
export async function GET(request: NextRequest) {
  const baseUrl = process.env.APP_URL || "http://localhost:3000";
  const refus = () => NextResponse.redirect(new URL("/login?erreur=lien", baseUrl));

  const email = await verifyMagicLinkToken(request.nextUrl.searchParams.get("token") ?? "");
  if (!email) return refus();
  const user = await findUtilisateurByEmail(email);
  if (!user || !user.actif || !accesActif(user.finAcces)) return refus();

  const reponse = NextResponse.redirect(new URL("/", baseUrl));
  reponse.cookies.set(NOM_COOKIE_SESSION, await creerJetonSession(user.email), optionsCookieSession(DUREE_SESSION_SECONDES));
  return reponse;
}
