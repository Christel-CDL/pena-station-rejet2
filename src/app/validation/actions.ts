"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { validerPrelevement } from "@/lib/airtable/prelevements";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { prevenirParEmail } from "@/lib/envoi-alertes";
import { analysesAValider } from "@/lib/validation";
import { maintenantParis } from "@/lib/passages-regles";

export type EtatValidation = { statut: "repos" | "ok" | "erreur"; message?: string; envoi?: number };

/**
 * Validation CDL d'un prélèvement du rejet 2. Droit revérifié ici (administratrice seule) ;
 * prélèvement relu dans Airtable. Après validation : e-mail si une VLE est dépassée sur les eaux traitées,
 * ou si les hydrocarbures de sortie atteignent 70 % de la VLE.
 */
export async function validerAnalyse(_prec: EtatValidation, formData: FormData): Promise<EtatValidation> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "valider_prelevement")) {
    return { statut: "erreur", message: "Vous n'avez pas le droit de valider une analyse.", envoi: Date.now() };
  }
  const id = String(formData.get("id") ?? "");
  if (formData.get("controle") !== "on") {
    return { statut: "erreur", message: "Cochez la case de contrôle : les valeurs ont été vérifiées sur le rapport du laboratoire.", envoi: Date.now() };
  }
  const aujourdhui = maintenantParis().date;
  let alertes;
  try {
    const d = await lireMesures();
    const a = analysesAValider(d).find((x) => x.prelevement.id === id);
    if (!a) return { statut: "erreur", message: "Prélèvement introuvable ou déjà validé.", envoi: Date.now() };
    await validerPrelevement(id, aujourdhui, utilisateur.id);
    console.info("[validation] prélèvement validé");
    alertes = [...a.depassements, ...(a.alerteHc ? [a.alerteHc] : [])];
  } catch (e) {
    console.error("[validation] validation impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Validation impossible pour le moment. Réessayez dans quelques minutes.", envoi: Date.now() };
  }
  let envoi: string | null = null;
  if (alertes.length > 0) {
    try {
      envoi = await prevenirParEmail(alertes, await listerUtilisateurs(), "/resultats");
    } catch (e) {
      console.error("[validation] comptes illisibles pour l'alerte :", e instanceof Error ? e.message : "erreur inconnue");
      envoi = "L'alerte n'a pas pu être envoyée : comptes momentanément illisibles.";
    }
  }
  refresh();
  return {
    statut: "ok",
    message: [
      "Prélèvement validé : il entre dans les tableaux de bord et les calculs de conformité.",
      alertes.length > 0 ? `${alertes.length} alerte(s) : ${alertes.map((x) => x.titre).join(" ; ")}.` : "",
      envoi ?? "",
    ].filter(Boolean).join(" "),
    envoi: Date.now(),
  };
}
