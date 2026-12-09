"use client";
import { useId, useRef, type ReactNode } from "react";

/**
 * Bouton qui ouvre une fenêtre (élément <dialog> natif : focus piégé, Échap pour fermer,
 * retour du focus au bouton). Le contenu peut être rendu côté serveur.
 */
export function Fenetre({ libelle, titre, children, large = false, classeBouton = "bouton-secondaire" }: {
  libelle: string;
  titre: string;
  children: ReactNode;
  large?: boolean;
  classeBouton?: string;
}) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className={classeBouton} aria-haspopup="dialog" onClick={() => fenetre.current?.showModal()}>{libelle}</button>
      <dialog ref={fenetre} className={large ? "fenetre-formulaire fenetre-large" : "fenetre-formulaire"} aria-labelledby={id}>
        <div className="fenetre-entete">
          <h2 id={id}>{titre}</h2>
          <button type="button" className="bouton-secondaire" onClick={() => fenetre.current?.close()} aria-label="Fermer la fenêtre">Fermer</button>
        </div>
        {children}
      </dialog>
    </>
  );
}
