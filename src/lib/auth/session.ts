import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getAuthSecretKey } from "./secret";
import { findUtilisateurByEmail, type Utilisateur } from "@/lib/airtable/utilisateurs";
import { accesActif } from "./acces";

export const NOM_COOKIE_SESSION = "pena_session";
export const DUREE_SESSION_SECONDES = 60 * 60 * 24 * 30;

/** Jeton de session : ne contient QUE l'e-mail. Rôle et statut sont relus à chaque requête. */
export async function creerJetonSession(email: string): Promise<string> {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DUREE_SESSION_SECONDES}s`)
    .sign(getAuthSecretKey());
}

export function optionsCookieSession(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function createSessionCookie(email: string) {
  const store = await cookies();
  store.set(NOM_COOKIE_SESSION, await creerJetonSession(email), optionsCookieSession(DUREE_SESSION_SECONDES));
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(NOM_COOKIE_SESSION);
}

async function getSessionEmail(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(NOM_COOKIE_SESSION)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getAuthSecretKey());
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

/**
 * Utilisateur connecté, avec ses droits à jour. Renvoie null si pas de session,
 * si l'e-mail n'existe plus, si le compte est suspendu ou si l'accès est expiré.
 */
export async function getCurrentUser(): Promise<Utilisateur | null> {
  const email = await getSessionEmail();
  if (!email) return null;
  const user = await findUtilisateurByEmail(email);
  if (!user || !user.actif || !accesActif(user.finAcces)) return null;
  return user;
}
