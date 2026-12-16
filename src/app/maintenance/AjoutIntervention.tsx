"use client";

import { useRef, useState } from "react";
import { InterventionForm, type ChoixEquipement } from "./InterventionForm";

/** Bouton « Ajouter une intervention » ouvrant le formulaire dans une fenêtre modale (<dialog> natif). */
export function AjoutIntervention(props: { aujourdhui: string; equipements: ChoixEquipement[]; equipementParDefaut: string; organisme: string; operateur: string }) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const [confirmation, setConfirmation] = useState("");
  return (
    <>
      <button type="button" className="bouton" onClick={() => { setConfirmation(""); fenetre.current?.showModal(); }}>
        Ajouter une intervention
      </button>
      <p role="status" aria-live="polite" className="message-ok">{confirmation}</p>
      <dialog ref={fenetre} className="fenetre-formulaire" aria-labelledby="t-ajout-intervention">
        <div className="fenetre-entete">
          <h2 id="t-ajout-intervention">Ajouter une intervention au carnet</h2>
          <button type="button" className="bouton-secondaire" onClick={() => fenetre.current?.close()} aria-label="Fermer la fenêtre">Fermer</button>
        </div>
        <InterventionForm {...props} onEnregistre={(message) => { setConfirmation(message); fenetre.current?.close(); }} />
      </dialog>
    </>
  );
}
