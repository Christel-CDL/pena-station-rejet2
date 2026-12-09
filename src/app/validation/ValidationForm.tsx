"use client";

import { useActionState } from "react";
import { validerAnalyse, type EtatValidation } from "./actions";

/** Validation d'un prélèvement, après contrôle des valeurs sur le rapport du laboratoire. */
export function ValidationForm({ id, libelle }: { id: string; libelle: string }) {
  const [etat, action, enCours] = useActionState<EtatValidation, FormData>(validerAnalyse, { statut: "repos" });
  return (
    <form action={action} className="formulaire validation-form">
      <input type="hidden" name="id" value={id} />
      <label className="choix-option case">
        <input type="checkbox" name="controle" required /> J&apos;ai contrôlé ces valeurs sur le rapport du laboratoire ({libelle}).
      </label>
      <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Validation…" : "Valider ce prélèvement"}</button>
      <p role="status" aria-live="polite" className={etat.statut === "erreur" ? "message-erreur" : "message-ok"}>
        {etat.statut !== "repos" ? etat.message : ""}
      </p>
    </form>
  );
}
