"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireParametresBassin, modifierParametreBassin } from "@/lib/airtable/parametres-bassin";
import { ligneHistoriqueBassin, validerParametre } from "@/lib/parametres-bassin";
import { maintenantParis } from "@/lib/passages-regles";

export type EtatParametre = { statut: "repos" | "ok" | "erreur"; message?: string; envoi?: number };

/** Modification d'un paramètre du bassin. Droit revérifié ici : administratrice et pilotage (parametrer_bassin). */
export async function modifierParametre(_prec: EtatParametre, formData: FormData): Promise<EtatParametre> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "parametrer_bassin")) return { statut: "erreur", message: "Vous n'avez pas le droit de modifier les paramètres du bassin.", envoi: Date.now() };
  const id = String(formData.get("id") ?? "");
  try {
    const avant = (await lireParametresBassin()).find((p) => p.id === id);
    if (!avant) return { statut: "erreur", message: "Paramètre introuvable.", envoi: Date.now() };
    const v = validerParametre({ valeur: String(formData.get("valeur") ?? ""), source: String(formData.get("source") ?? "") }, avant);
    if (!v.ok) return { statut: "erreur", message: v.erreur, envoi: Date.now() };
    const aujourdhui = maintenantParis().date;
    await modifierParametreBassin(avant, v.valeur, ligneHistoriqueBassin(aujourdhui, u.nom, avant, v.valeur), aujourdhui, u.id);
    console.info("[meteo] paramètre du bassin modifié");
  } catch (e) {
    console.error("[meteo] modification impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", envoi: Date.now() };
  }
  refresh();
  return { statut: "ok", message: "Paramètre enregistré et tracé dans l'historique.", envoi: Date.now() };
}
