"use client";

/** Ouvre la boîte d'impression du navigateur : choisir « Enregistrer au format PDF ». */
export function Imprimer() {
  return (
    <button type="button" className="bouton" onClick={() => window.print()}>
      Enregistrer en PDF
    </button>
  );
}
