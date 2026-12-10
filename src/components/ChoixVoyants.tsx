import { CLES_VOYANTS, ETATS_VOYANT, NON_RELEVE, VOYANTS, type CleVoyant, type EtatVoyant } from "@/lib/saisie-regles";

// Voyants du coffret d'alarme Labkotec idSET-34 du décanteur lamellaire (décision du 10/12/2026,
// rapport de constats CS26-016) : vert = pas d'alarme, rouge = niveau haut, entretien à faire.
// Forme ET couleur, pour ne pas dépendre de la seule couleur : point vert, carré orange (charte de l'app).

export function PastilleVoyant({ etat }: { etat: EtatVoyant | null }) {
  if (etat === null) return <span className="voyant-texte">Non relevé</span>;
  return (
    <span className="pastille-voyant">
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="voyant">
        {etat === "Vert" ? <circle cx="8" cy="8" r="6.5" fill="#1F8A4C" /> : <rect x="2" y="2" width="12" height="12" fill="#C2410C" />}
      </svg>
      {etat === "Vert" ? "Vert" : "Rouge"}
    </span>
  );
}

const AIDE: Record<CleVoyant, string> = {
  voyantBoues: "Sonde boues du coffret d'alarme (idSET-34).",
  voyantHc: "Sonde hydrocarbures du coffret d'alarme (idSET-34), séparateur intégré au décanteur.",
};

/** Choix obligatoire pour chaque voyant : vert, rouge ou « non relevé » (jamais supposé). */
export function ChoixVoyants({ valeur, erreur }: { valeur: (cle: CleVoyant) => string; erreur: (cle: CleVoyant) => string | undefined }) {
  return (
    <>
      {CLES_VOYANTS.map((cle) => (
        <fieldset key={cle} className="choix-voyant" aria-invalid={erreur(cle) ? true : undefined} aria-describedby={erreur(cle) ? `${cle}-erreur` : `${cle}-aide`}>
          <legend>{VOYANTS[cle].libelle}</legend>
          <div className="choix">
            {[...ETATS_VOYANT, NON_RELEVE].map((e, i) => (
              <label key={e} className="choix-option">
                <input type="radio" name={cle} value={e} id={i === 0 ? cle : undefined} defaultChecked={valeur(cle) === e} required />
                {e === NON_RELEVE ? e : <PastilleVoyant etat={e as EtatVoyant} />}
              </label>
            ))}
          </div>
          <span id={`${cle}-aide`} className="aide">{AIDE[cle]}</span>
          {erreur(cle) && <span id={`${cle}-erreur`} className="message-erreur">{erreur(cle)}</span>}
        </fieldset>
      ))}
    </>
  );
}
