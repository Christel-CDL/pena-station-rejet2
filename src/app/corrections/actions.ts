"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { appliquerCorrection, lireRelevesCorrigeables } from "@/lib/airtable/releves";
import { CHAMPS_CORRIGEABLES, avertissements, ligneHistorique, validerCorrection } from "@/lib/correction-saisie";
import { maintenantParis } from "@/lib/passages-regles";
import type { Erreur } from "@/lib/saisie-regles";

export type EtatCorrection = {
  statut: "repos" | "ok" | "erreur";
  message?: string;
  erreurs?: Erreur[];
  avertissements?: string[];
  valeurs?: Record<string, string>;
  envoi?: number;
};

/**
 * Correction d'un relevé par l'administratrice. Droit revérifié ici (corriger_saisie) ;
 * la valeur de départ est relue dans Airtable, jamais prise du formulaire.
 */
export async function corrigerReleve(_prec: EtatCorrection, formData: FormData): Promise<EtatCorrection> {
  const u = await getCurrentUser();
  if (!u || !can(u.role, "corriger_saisie")) return { statut: "erreur", message: "Seule l'administratrice peut corriger une saisie.", envoi: Date.now() };
  const id = String(formData.get("id") ?? "");
  const brut = Object.fromEntries([...CHAMPS_CORRIGEABLES.map((c) => c.cle), "motif"].map((k) => [k, String(formData.get(k) ?? "")]));
  const aujourdhui = maintenantParis().date;
  try {
    const releves = await lireRelevesCorrigeables();
    const avant = releves.find((r) => r.id === id);
    if (!avant) return { statut: "erreur", message: "Relevé introuvable : il a peut-être été supprimé.", valeurs: brut, envoi: Date.now() };
    const v = validerCorrection(brut, avant, { aujourdhui, autres: releves.filter((r) => r.id !== id) });
    if (!v.ok) return { statut: "erreur", message: "La correction n'a pas été enregistrée.", erreurs: v.erreurs, valeurs: brut, envoi: Date.now() };
    await appliquerCorrection(avant, v.valeur, ligneHistorique(aujourdhui, u.nom, v.valeur), aujourdhui);
    console.info("[corrections] relevé corrigé");
    refresh();
    const n = v.valeur.changements.length;
    return {
      statut: "ok",
      message: `Correction enregistrée (${n} champ${n > 1 ? "s" : ""}) et tracée dans l'historique du relevé.`,
      avertissements: avertissements(v.valeur, avant.passageIds.length > 0),
      envoi: Date.now(),
    };
  } catch (e) {
    console.error("[corrections] correction impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return { statut: "erreur", message: "Enregistrement impossible pour le moment. Réessayez dans quelques minutes.", valeurs: brut, envoi: Date.now() };
  }
}
