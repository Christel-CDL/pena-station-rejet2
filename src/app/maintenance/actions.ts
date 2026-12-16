"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { creerIntervention, joindrePiece, lireOrganes } from "@/lib/airtable/maintenance";
import { NOMBRE_MAX_PIECES, controlerPiece, typePiece, validerIntervention } from "@/lib/maintenance";
import { maintenantParis } from "@/lib/passages-regles";

export type EtatIntervention = { statut: "repos" | "ok" | "erreur"; message?: string; envoi?: number };

const erreur = (message: string): EtatIntervention => ({ statut: "erreur", message, envoi: Date.now() });

/**
 * Ajout d'une intervention au carnet de maintenance. Droit revérifié ici, jamais seulement masqué dans l'interface.
 * L'équipement est relu dans Airtable (organe actif) ; les pièces jointes sont contrôlées à leur signature.
 */
export async function ajouterIntervention(_prec: EtatIntervention, formData: FormData): Promise<EtatIntervention> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "saisir_maintenance")) return erreur("Vous n'avez pas le droit de saisir une intervention.");

  const brut = Object.fromEntries(
    ["date", "heure", "equipement", "nature", "resultat", "valeurs", "observations", "organisme", "operateur"].map((k) => [k, String(formData.get(k) ?? "")]),
  );

  // Pièces jointes : contrôlées avant toute écriture.
  const fichiers = formData.getAll("pieces").filter((f): f is File => f instanceof File && f.size > 0);
  if (fichiers.length > NOMBRE_MAX_PIECES) return erreur(`${NOMBRE_MAX_PIECES} pièces jointes au plus par intervention.`);
  const pieces: { nom: string; type: string; contenu: Uint8Array }[] = [];
  for (const f of fichiers) {
    const contenu = new Uint8Array(await f.arrayBuffer());
    const probleme = controlerPiece(f.name, f.size, contenu.subarray(0, 8));
    if (probleme) return erreur(probleme);
    pieces.push({ nom: f.name, type: typePiece(f.name, contenu.subarray(0, 8)) as string, contenu });
  }

  let id: string;
  try {
    const v = validerIntervention(brut, maintenantParis().date, await lireOrganes());
    if (!v.ok) return erreur(v.erreur);
    id = await creerIntervention(v.valeur, utilisateur.id);
    console.info("[maintenance] intervention ajoutée");
  } catch (e) {
    console.error("[maintenance] ajout impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return erreur("Enregistrement impossible pour le moment. Réessayez dans quelques minutes.");
  }

  // Un échec de téléversement n'annule pas l'intervention : il est signalé.
  let echecs = 0;
  for (const p of pieces) {
    try {
      await joindrePiece(id, p.nom, p.type, p.contenu);
    } catch (e) {
      echecs++;
      console.error("[maintenance] pièce jointe refusée :", e instanceof Error ? e.message : "erreur inconnue");
    }
  }
  refresh();
  const suite = echecs ? ` ${echecs} pièce${echecs > 1 ? "s" : ""} jointe${echecs > 1 ? "s" : ""} n'${echecs > 1 ? "ont" : "a"} pas pu être enregistrée${echecs > 1 ? "s" : ""} : signalez-le à l'administratrice.` : "";
  return { statut: "ok", message: `Intervention ajoutée au carnet.${suite}`, envoi: Date.now() };
}
