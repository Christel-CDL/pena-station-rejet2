import { nombre } from "@/lib/format";

export type PointGraphique = {
  libelle: string;
  sousLibelle?: string;
  valeur: number | null; // déjà dans l'unité affichée
  inferieurLQ: boolean; // valeur = LQ, marqueur creux
  recircule: boolean;
};

type Ligne = { valeur: number; libelle: string; tirets?: boolean };

const L = 640;
const H = 240;
const G = 44; // marge gauche
const D = 28;
const HAUT = 16;
const BAS = 44;
export const ROUGE_SEUIL = "#B91C1C"; // contraste 6,5:1 sur blanc

/**
 * Série temporelle en SVG, rendue côté serveur (aucun script). Les valeurs < LQ sont tracées
 * à la LQ avec un marqueur creux ; un tableau des valeurs accompagne le graphique.
 */
export function GraphiqueSerie({
  titre,
  unite,
  points,
  lignes = [],
  bande,
  yMax,
}: {
  titre: string;
  unite: string;
  points: PointGraphique[];
  lignes?: Ligne[];
  bande?: { min: number; max: number };
  yMax: number;
}) {
  if (points.length === 0) return <p className="vide">Aucune mesure à tracer.</p>;
  const largeur = L - G - D;
  const hauteur = H - HAUT - BAS;
  const pas = points.length > 1 ? largeur / (points.length - 1) : 0;
  const x = (i: number) => G + (points.length > 1 ? i * pas : largeur / 2);
  const y = (v: number) => HAUT + hauteur - (Math.min(v, yMax) / yMax) * hauteur;
  const graduations = [0, yMax / 2, yMax];

  // Zones recirculées (pas de rejet au milieu) : rectangles gris derrière les points concernés.
  const zones: { debut: number; fin: number }[] = [];
  points.forEach((p, i) => {
    if (!p.recircule) return;
    const derniere = zones.at(-1);
    if (derniere && derniere.fin === i - 1) derniere.fin = i;
    else zones.push({ debut: i, fin: i });
  });
  const demi = points.length > 1 ? pas / 2 : largeur / 2;

  const traces = points
    .map((p, i) => (p.valeur === null ? null : `${x(i)},${y(p.valeur)}`))
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="graphique">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`${titre} : voir le tableau des valeurs sous le graphique`}>
        {zones.map((z, i) => {
          const x0 = Math.max(G, x(z.debut) - demi);
          const largeurZone = Math.min(L - D, x(z.fin) + demi) - x0;
          return (
            <g key={i}>
              <rect x={x0} y={HAUT} width={largeurZone} height={hauteur} fill="#e4e6e1" />
              {/* Libellé dans la zone : le fond gris se lit sans légende. */}
              <text x={x0 + 6} y={HAUT + 18} fontSize="15" fontWeight="600" fill="#3f4540">{largeurZone > 260 ? "Eaux recirculées (pas de rejet)" : "Recirculé"}</text>
            </g>
          );
        })}
        {bande && <rect x={G} y={y(bande.max)} width={largeur} height={y(bande.min) - y(bande.max)} fill="#dfeee6" />}
        {graduations.map((g) => (
          <g key={g}>
            <line x1={G} x2={L - D} y1={y(g)} y2={y(g)} stroke="#d5d8d2" />
            <text x={G - 6} y={y(g) + 4} textAnchor="end" fontSize="11" fill="#3f4540">{nombre(g)}</text>
          </g>
        ))}
        {lignes.filter((l) => l.valeur <= yMax).map((l) => (
          <g key={l.libelle}>
            {/* Seuils en rouge (demande de Christel, 08/12/2026) pour les distinguer de la courbe. */}
            <line x1={G} x2={L - D} y1={y(l.valeur)} y2={y(l.valeur)} stroke={ROUGE_SEUIL} strokeWidth="2" strokeDasharray={l.tirets ? "6 4" : undefined} />
            <text x={L - D - 4} y={y(l.valeur) - 5} textAnchor="end" fontSize="11" fontWeight="600" fill={ROUGE_SEUIL}>{l.libelle}</text>
          </g>
        ))}
        <polyline points={traces} fill="none" stroke="#0b5e5a" strokeWidth="2" />
        {points.map((p, i) =>
          p.valeur === null ? null : (
            <circle key={i} cx={x(i)} cy={y(p.valeur)} r="4.5" fill={p.inferieurLQ ? "#fff" : "#0b5e5a"} stroke="#0b5e5a" strokeWidth="2" />
          ),
        )}
        {points.map((p, i) => (
          <g key={`l${i}`}>
            <text x={x(i)} y={H - BAS + 16} textAnchor="middle" fontSize="11" fill="#1d1d1b">{p.libelle}</text>
            {p.sousLibelle && <text x={x(i)} y={H - BAS + 30} textAnchor="middle" fontSize="10" fill="#3f4540">{p.sousLibelle}</text>}
          </g>
        ))}
      </svg>
      <details>
        <summary>Valeurs ({unite})</summary>
        <table className="tableau-compact">
          <thead><tr><th scope="col">Prélèvement</th><th scope="col">Valeur</th><th scope="col">Devenir</th></tr></thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={i}>
                <td>{p.libelle}{p.sousLibelle ? ` (${p.sousLibelle})` : ""}</td>
                <td>{p.valeur === null ? "—" : `${p.inferieurLQ ? "< " : ""}${nombre(p.valeur)}`}</td>
                <td>{p.recircule ? "Recirculé" : "Rejet ou à confirmer"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
