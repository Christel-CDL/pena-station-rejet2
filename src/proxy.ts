import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const NOM_COOKIE_SESSION = "pena_session";

// Garde légère (Edge) : vérifie seulement qu'un cookie de session signé existe.
// Les droits (rôle, statut, fin d'accès) sont revérifiés à chaque page et action
// côté serveur (getCurrentUser), car ils se lisent dans Airtable.
async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(NOM_COOKIE_SESSION)?.value;
  const secret = process.env.AUTH_SECRET;
  if (!token || !secret) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publique =
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    // Icônes et manifeste : lus par le navigateur et le téléphone sans session (page de connexion, écran d'accueil).
    pathname === "/icon.png" ||
    pathname === "/apple-icon.png" ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/icone-");

  // APP_URL plutôt que request.url : derrière Traefik, ce dernier vaut 0.0.0.0:3000.
  const baseUrl = process.env.APP_URL || "http://localhost:3000";
  const connecte = await hasValidSession(request);

  if (!connecte && !publique) {
    return NextResponse.redirect(new URL("/login", baseUrl));
  }
  if (connecte && pathname.startsWith("/login")) {
    return NextResponse.redirect(new URL("/", baseUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|manifest.webmanifest|icone-).*)"],
};
