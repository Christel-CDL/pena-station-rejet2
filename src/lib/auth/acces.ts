// Date de fin d'accès facultative (remplacements, PASSATION § 3). Module pur.
// La date de fin est incluse : l'accès tient jusqu'à la fin de ce jour-là.
export function accesActif(finAcces: string | null | undefined, maintenant: Date = new Date()): boolean {
  if (!finAcces) return true;
  const fin = new Date(finAcces);
  if (Number.isNaN(fin.getTime())) return false;
  fin.setHours(23, 59, 59, 999);
  return maintenant.getTime() <= fin.getTime();
}
