"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { creerPassage, lirePassages, marquerAnnule } from "@/lib/airtable/passages";
import { intervenantsPour, maintenantParis, peutAnnuler, validerPlanification } from "@/lib/passages-regles";

export type EtatPlanification = { statut: "repos" | "ok" | "erreur"; message?: string };

/** Planifier un passage. Droits revérifiés ici, jamais seulement masqués dans l'interface. */
export async function planifierPassage(_prec: EtatPlanification, formData: FormData): Promise<EtatPlanification> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "planifier_passage")) {
    return { statut: "erreur", message: "Vous n'avez pas le droit de planifier un passage." };
  }
  try {
    const autorises = intervenantsPour(utilisateur.role, await listerUtilisateurs()).map((u) => u.id);
    const saisie = Object.fromEntries(["date", "creneau", "motif", "intervenant", "observations"].map((k) => [k, String(formData.get(k) ?? "")]));
    const v = validerPlanification(saisie, autorises, maintenantParis().date);
    if (!v.ok) return { statut: "erreur", message: v.erreur };
    await creerPassage(v.valeur, utilisateur.id);
    console.info("[passages] passage planifié");
  } catch (e) {
    console.error("[passages] planification impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes." };
  }
  refresh();
  return { statut: "ok", message: "Passage enregistré." };
}

/** Annuler un passage encore prévu et non passé. */
export async function annulerPassage(formData: FormData): Promise<void> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "planifier_passage")) return;
  const id = String(formData.get("id") ?? "");
  try {
    const [passages, utilisateurs] = await Promise.all([lirePassages(), listerUtilisateurs()]);
    const passage = passages.find((p) => p.id === id);
    if (!passage || passage.statut !== "Prévu" || passage.date < maintenantParis().date) return;
    if (!peutAnnuler(utilisateur.role, passage, utilisateurs)) return;
    await marquerAnnule(id);
    console.info("[passages] passage annulé");
  } catch (e) {
    console.error("[passages] annulation impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return;
  }
  refresh();
}
