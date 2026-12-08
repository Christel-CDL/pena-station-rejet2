import "server-only";
import { LONGUEUR_MIN_SECRET, secretValide } from "./secret-regles";

let cached: Uint8Array | null = null;

/** Clé de signature JWT (jetons de lien magique et cookie de session). */
export function getAuthSecretKey(): Uint8Array {
  if (cached) return cached;
  const secret = process.env.AUTH_SECRET;
  if (!secretValide(secret)) {
    throw new Error(
      `AUTH_SECRET manquant ou trop court (${LONGUEUR_MIN_SECRET} caractères minimum). Générez-en un avec : openssl rand -base64 32`,
    );
  }
  cached = new TextEncoder().encode(secret);
  return cached;
}
