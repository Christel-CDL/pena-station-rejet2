import type { Etat } from "@/lib/conformite/regles";

// Voyants de conformité (CLAUDE.md) : forme ET couleur, pour ne pas dépendre de la seule couleur.
// Conforme : point vert #1F8A4C. Non conforme : carré orange #C2410C. Non interprétable : cercle gris creux.
const LIBELLES: Record<Etat, string> = {
  conforme: "Conforme",
  non_conforme: "Non conforme",
  non_interpretable: "Non interprétable (LQ supérieure au seuil)",
  sans_seuil: "Sans seuil",
  sans_mesure: "Non mesuré",
  pas_de_rejet: "Pas de rejet (eaux recirculées)",
};

export function libelleEtat(etat: Etat): string {
  return LIBELLES[etat];
}

export function Voyant({ etat }: { etat: Etat }) {
  const label = LIBELLES[etat];
  if (etat === "sans_seuil" || etat === "sans_mesure") return <span className="voyant-texte">—<span className="sr">{label}</span></span>;
  if (etat === "pas_de_rejet") return <span className="voyant-texte">Pas de rejet</span>;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={label} className="voyant">
      <title>{label}</title>
      {etat === "conforme" && <circle cx="8" cy="8" r="6.5" fill="#1F8A4C" />}
      {etat === "non_conforme" && <rect x="2" y="2" width="12" height="12" fill="#C2410C" />}
      {etat === "non_interpretable" && <circle cx="8" cy="8" r="5.5" fill="none" stroke="#6b706c" strokeWidth="2" />}
    </svg>
  );
}

export function Legende() {
  return (
    <p className="legende" aria-label="Légende des voyants">
      <span><Voyant etat="conforme" /> Conforme</span>
      <span><Voyant etat="non_conforme" /> Non conforme</span>
      <span><Voyant etat="non_interpretable" /> Non interprétable (LQ &gt; seuil)</span>
    </p>
  );
}
