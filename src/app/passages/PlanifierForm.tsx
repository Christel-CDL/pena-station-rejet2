"use client";

import { useActionState } from "react";
import { planifierPassage, type EtatPlanification } from "./actions";
import { CRENEAUX, MOTIFS } from "@/lib/passages-regles";

export function PlanifierForm({
  intervenants,
  intervenantParDefaut,
  aujourdhui,
}: {
  intervenants: { id: string; nom: string; organisation: string }[];
  intervenantParDefaut?: string;
  aujourdhui: string;
}) {
  const [etat, action, enCours] = useActionState<EtatPlanification, FormData>(planifierPassage, { statut: "repos" });
  if (intervenants.length === 0) {
    return <p className="vide">Aucun intervenant possible : ajoutez le compte de l&apos;intervenant (rôle « prestataire », organisation SOLREM ou PENA Métaux) dans la table UTILISATEURS.</p>;
  }
  return (
    <form action={action} className="formulaire">
      <label>
        Date
        <input type="date" name="date" required min={aujourdhui} />
      </label>
      <fieldset>
        <legend>Créneau</legend>
        <div className="choix">
          {CRENEAUX.map((c, i) => (
            <label key={c} className="choix-option">
              <input type="radio" name="creneau" value={c} defaultChecked={i === 0} /> {c}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Intervenant
        <select name="intervenant" defaultValue={intervenantParDefaut ?? intervenants[0].id} required>
          {intervenants.map((u) => (
            <option key={u.id} value={u.id}>{u.nom}{u.organisation ? ` (${u.organisation})` : ""}</option>
          ))}
        </select>
      </label>
      <label>
        Motif
        <select name="motif" required defaultValue={MOTIFS[0]}>
          {MOTIFS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
      <label>
        Observations (facultatif)
        <textarea name="observations" rows={2} maxLength={1000} />
      </label>
      <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer le passage"}</button>
      <p role="status" aria-live="polite" className={etat.statut === "erreur" ? "message-erreur" : "message-ok"}>
        {etat.statut !== "repos" ? etat.message : ""}
      </p>
    </form>
  );
}
