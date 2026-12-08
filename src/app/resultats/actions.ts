"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { changerDevenirPrelevement } from "@/lib/airtable/prelevements";
import { DEVENIRS, peutChangerDevenir } from "@/lib/resultats";
import { POINTS_SORTIE } from "@/lib/vue-ensemble";

/**
 * « Rejet au milieu » d'un prélèvement d'eaux traitées : saisi par SOLREM, corrigeable par l'administratrice.
 * Il conditionne le flux rejeté. Droits revérifiés ici, sur la valeur relue dans Airtable.
 */
export async function changerDevenir(formData: FormData): Promise<void> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) return;
  const peutSaisir = can(utilisateur.role, "saisir_passage");
  const peutCorriger = can(utilisateur.role, "corriger_saisie");
  if (!peutSaisir && !peutCorriger) return;

  const id = String(formData.get("id") ?? "");
  const devenir = String(formData.get("devenir") ?? "");
  const cible = DEVENIRS.find((d) => d === devenir);
  if (!cible) return;
  try {
    const p = (await lireMesures()).prelevements.find((x) => x.id === id);
    if (!p || p.rejet !== "Rejet 2" || !POINTS_SORTIE.includes(p.point)) return;
    // Un prélèvement non validé n'est visible que de qui peut valider : pas de modification à l'aveugle.
    if (!p.valide && !can(utilisateur.role, "valider_prelevement")) return;
    if (!peutChangerDevenir(p.devenir, peutSaisir, peutCorriger) || p.devenir === cible) return;
    await changerDevenirPrelevement(id, cible);
    console.info("[resultats] devenir des eaux modifié");
  } catch (e) {
    console.error("[resultats] modification impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return;
  }
  refresh();
}
