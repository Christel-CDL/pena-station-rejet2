"use client";

import { useActionState } from "react";
import { modifierParametre, type EtatParametre } from "./actions";

/** Modification d'un paramètre du bassin (administratrice et pilotage) : valeur et source, tracées. */
export function ParametreForm({ id, valeur, source, unite, aide }: { id: string; valeur: string; source: string; unite: string; aide: string }) {
  const [etat, action, enCours] = useActionState<EtatParametre, FormData>(modifierParametre, { statut: "repos" });
  return (
    <details>
      <summary>Modifier</summary>
      <form action={action} className="formulaire" key={etat.statut === "ok" ? etat.envoi : "parametre"}>
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`valeur-${id}`}>
          Valeur{unite ? ` (${unite})` : ""}
          <input id={`valeur-${id}`} name="valeur" type="text" inputMode="decimal" autoComplete="off" defaultValue={valeur} />
          <span className="aide">{aide} Laisser vide pour revenir à « à renseigner ».</span>
        </label>
        <label htmlFor={`source-${id}`}>
          Source (obligatoire)
          <input id={`source-${id}`} name="source" type="text" maxLength={500} defaultValue={source} placeholder="Ex. plan de récolement, étude Antea, relevé sur site" required />
        </label>
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</button>
        <p role="status" aria-live="polite" className={etat.statut === "erreur" ? "message-erreur" : "message-ok"}>
          {etat.statut !== "repos" ? etat.message : ""}
        </p>
      </form>
    </details>
  );
}
