"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { changerStatut, creerCommentaire, lireCommentaires } from "@/lib/airtable/commentaires";
import { STATUTS_COMMENTAIRE, transitionPermise, validerCommentaire, type StatutCommentaire } from "@/lib/commentaires";
import { maintenantParis } from "@/lib/passages-regles";

export type EtatCommentaire = { statut: "repos" | "ok" | "erreur"; message?: string; envoi?: number };

/** Nouveau commentaire d'analyse. Droit revérifié ici : administratrice seule (commenter_analyse). */
export async function ajouterCommentaire(_prec: EtatCommentaire, formData: FormData): Promise<EtatCommentaire> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "commenter_analyse")) return { statut: "erreur", message: "Seule l'administratrice peut ajouter un commentaire d'analyse.", envoi: Date.now() };
  const brut = Object.fromEntries(["ecran", "titre", "texte", "redaction", "diffusion"].map((k) => [k, String(formData.get(k) ?? "")]));
  const v = validerCommentaire(brut, { aujourdhui: maintenantParis().date, nomAuteur: u.nom });
  if (!v.ok) return { statut: "erreur", message: v.erreur, envoi: Date.now() };
  try {
    await creerCommentaire(v.valeur, u.id);
    console.info("[commentaires] commentaire ajouté");
  } catch (e) {
    console.error("[commentaires] ajout impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", envoi: Date.now() };
  }
  refresh();
  return { statut: "ok", message: "Commentaire ajouté, à valider.", envoi: Date.now() };
}

/** Valider, retirer ou remettre à valider un commentaire. Droit et transition revérifiés côté serveur. */
export async function modifierStatutCommentaire(formData: FormData): Promise<void> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "commenter_analyse")) return;
  const id = String(formData.get("id") ?? "");
  const vers = String(formData.get("statut") ?? "");
  if (!(STATUTS_COMMENTAIRE as readonly string[]).includes(vers)) return;
  try {
    const actuel = (await lireCommentaires()).find((c) => c.id === id);
    if (!actuel || !transitionPermise(actuel.statut, vers as StatutCommentaire)) return;
    await changerStatut(id, vers as StatutCommentaire, maintenantParis().date);
    console.info("[commentaires] statut modifié");
  } catch (e) {
    console.error("[commentaires] modification impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return;
  }
  refresh();
}
