"use client";

import { useActionState } from "react";
import Link from "next/link";
import { supprimerReleve, type EtatSuppression } from "../../actions";

export function SuppressionForm({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState<EtatSuppression, FormData>(supprimerReleve, { statut: "repos" });
  const erreur = (cle: string) => etat.erreurs?.find((e) => e.champ === cle)?.message;

  return (
    <form key={etat.envoi ?? 0} action={action} className="formulaire saisie" noValidate>
      <input type="hidden" name="id" value={id} />
      {etat.statut === "erreur" && (
        <div role="alert" className="alerte">
          <p><strong>{etat.message}</strong></p>
          {etat.erreurs && etat.erreurs.length > 0 && (
            <ul>{etat.erreurs.map((e) => <li key={e.champ}><a href={`#${e.champ}`}>{e.message}</a></li>)}</ul>
          )}
        </div>
      )}
      <label htmlFor="motif">
        Motif de la suppression (obligatoire, conservé dans l&apos;historique)
        <textarea
          name="motif"
          id="motif"
          rows={2}
          maxLength={500}
          required
          defaultValue={etat.motif ?? ""}
          aria-invalid={erreur("motif") ? true : undefined}
          aria-describedby={erreur("motif") ? "motif-erreur" : undefined}
        />
        {erreur("motif") && <span id="motif-erreur" className="message-erreur">{erreur("motif")}</span>}
      </label>
      <label className="choix-option case" htmlFor="confirmation">
        <input
          type="checkbox"
          name="confirmation"
          id="confirmation"
          aria-invalid={erreur("confirmation") ? true : undefined}
          aria-describedby={erreur("confirmation") ? "confirmation-erreur" : undefined}
        />{" "}
        Je confirme la suppression de ce relevé
      </label>
      {erreur("confirmation") && <span id="confirmation-erreur" className="message-erreur">{erreur("confirmation")}</span>}
      <button type="submit" className="bouton bouton-large bouton-danger" disabled={enCours}>{enCours ? "Suppression…" : "Supprimer le relevé"}</button>
      <Link href="/corrections" className="bouton-secondaire">Annuler</Link>
    </form>
  );
}
