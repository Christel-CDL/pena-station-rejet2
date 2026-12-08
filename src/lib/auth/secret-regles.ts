// Règle sur le secret de signature. Module pur, testable.
export const LONGUEUR_MIN_SECRET = 32;

export function secretValide(secret: string | undefined): boolean {
  return typeof secret === "string" && secret.length >= LONGUEUR_MIN_SECRET;
}
