"use client";

import { useActionState } from "react";
import { ajouterCommentaire, type EtatCommentaire } from "@/app/commentaires/actions";
import { DIFFUSIONS, type Ecran } from "@/lib/commentaires";

/** Ajout d'un commentaire d'analyse (administratrice). Signature et date sont posées côté serveur. */
export function CommentaireForm({ ecran }: { ecran: Ecran }) {
  const [etat, action, enCours] = useActionState<EtatCommentaire, FormData>(ajouterCommentaire, { statut: "repos" });
  return (
    <>
      {etat.statut !== "repos" && (
        <p role={etat.statut === "erreur" ? "alert" : "status"} className={etat.statut === "erreur" ? "alerte" : "message-ok"}>{etat.message}</p>
      )}
      <form action={action} className="formulaire" key={etat.statut === "ok" ? etat.envoi : "formulaire"}>
        <input type="hidden" name="ecran" value={ecran} />
        <label>
          Titre (facultatif)
          <input type="text" name="titre" maxLength={200} />
        </label>
        <label>
          Commentaire
          <textarea name="texte" rows={4} maxLength={4000} required />
        </label>
        <fieldset>
          <legend>Rédaction</legend>
          <label className="choix-option"><input type="radio" name="redaction" value="moi" defaultChecked /> Rédigé par moi</label>
          <label className="choix-option"><input type="radio" name="redaction" value="assistant" /> Rédigé par Claude (assistant IA) pour moi</label>
        </fieldset>
        <label>
          Diffusion une fois validé
          <select name="diffusion" defaultValue="Sans SOLREM">
            {DIFFUSIONS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Ajouter (à valider)"}</button>
      </form>
    </>
  );
}
