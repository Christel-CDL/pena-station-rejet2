import { nombre } from "@/lib/format";

export type PointGraphique = {
  libelle: string;
  sousLibelle?: string;
  valeur: number | null; // déjà dans l'unité affichée
  inferieurLQ: boolean; // valeur = LQ, marqueur creux
  recircule: boolean;
  avantFinition?: boolean; // sortie du décanteur lamellaire (référence « avant finition »)
};

type Ligne = { valeur: number; libelle: string; tirets?: boolean };

const L = 640;
const G = 44; // marge gauche
const D = 28;
const HAUT = 16;
const HAUTEUR = 180; // zone de tracé
export const ROUGE_SEUIL = "#B91C1C"; // contraste 6,5:1 sur blanc
const VERT = "#0b5e5a";
const GRIS = "#5f6b66"; // sortie du décanteur ; contraste 5,6:1 sur blanc
const LARGEUR_LIBELLE = 62; // en dessous, les dates sont inclinées pour ne pas se chevaucher

/**
 * Série temporelle en SVG, rendue côté serveur (aucun script). Les valeurs < LQ sont tracées
 * à la LQ avec un marqueur creux ; un tableau des valeurs accompagne le graphique.
 * Les points « avant finition » (sortie du décanteur) forment un groupe séparé : carrés gris,
 * trait distinct, intervalle et légende sous l'axe, pour ne pas les confondre avec le rejet après l'unité.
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
  const avant = points.filter((p) => p.avantFinition).length;
  const deuxGroupes = avant > 0 && avant < points.length;
  // Emplacements : un intervalle vide sépare les deux groupes.
  const place = (i: number) => (deuxGroupes && !points[i].avantFinition ? i + 1 : i);
  const emplacements = points.length + (deuxGroupes ? 1 : 0);
  const pas = emplacements > 1 ? largeur / (emplacements - 1) : 0;
  const x = (i: number) => G + (emplacements > 1 ? place(i) * pas : largeur / 2);
  const incline = emplacements > 1 && pas < LARGEUR_LIBELLE;
  const texte = (p: PointGraphique) => (incline && p.sousLibelle ? `${p.libelle} (${p.sousLibelle})` : p.libelle);
  const basAxe = HAUT + HAUTEUR;
  // Hauteur fixe (dates inclinées et légende comprises) : les graphiques d'une même ligne restent alignés.
  const yLegende = basAxe + 58 + 14;
  const H = yLegende + 10;
  const y = (v: number) => HAUT + HAUTEUR - (Math.min(v, yMax) / yMax) * HAUTEUR;
  const graduations = [0, yMax / 2, yMax];

  // Zones recirculées (pas de rejet au milieu) : rectangles gris derrière les points concernés.
  const zones: { debut: number; fin: number }[] = [];
  points.forEach((p, i) => {
    if (!p.recircule) return;
    const derniere = zones.at(-1);
    if (derniere && derniere.fin === i - 1) derniere.fin = i;
    else zones.push({ debut: i, fin: i });
  });
  const demi = emplacements > 1 ? pas / 2 : largeur / 2;

  const trace = (filtre: (p: PointGraphique) => boolean) =>
    points
      .map((p, i) => (p.valeur === null || !filtre(p) ? null : `${x(i)},${y(p.valeur)}`))
      .filter(Boolean)
      .join(" ");
  const iDernierAvant = points.findLastIndex((p) => p.avantFinition);
  const xSeparation = deuxGroupes ? G + (place(iDernierAvant) + 1) * pas : null;
  const centre = (debut: number, fin: number) => (x(debut) + x(fin)) / 2;

  return (
    <figure className="graphique">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`${titre} : voir le tableau des valeurs sous le graphique`}>
        {zones.map((z, i) => {
          const x0 = Math.max(G, x(z.debut) - demi);
          const largeurZone = Math.min(L - D, x(z.fin) + demi) - x0;
          return (
            <g key={i}>
              <rect x={x0} y={HAUT} width={largeurZone} height={HAUTEUR} fill="#e4e6e1" />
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
        {xSeparation !== null && <line x1={xSeparation} x2={xSeparation} y1={HAUT} y2={basAxe} stroke="#8a918c" strokeDasharray="3 3" />}
        {lignes.filter((l) => l.valeur <= yMax).map((l) => (
          <g key={l.libelle}>
            {/* Seuils en rouge (demande de Christel, 08/12/2026) pour les distinguer de la courbe. */}
            <line x1={G} x2={L - D} y1={y(l.valeur)} y2={y(l.valeur)} stroke={ROUGE_SEUIL} strokeWidth="2" strokeDasharray={l.tirets ? "6 4" : undefined} />
            <text x={L - D - 4} y={y(l.valeur) - 5} textAnchor="end" fontSize="11" fontWeight="600" fill={ROUGE_SEUIL}>{l.libelle}</text>
          </g>
        ))}
        {avant > 0 && <polyline points={trace((p) => !!p.avantFinition)} fill="none" stroke={GRIS} strokeWidth="2" strokeDasharray="5 3" />}
        <polyline points={trace((p) => !p.avantFinition)} fill="none" stroke={VERT} strokeWidth="2" />
        {points.map((p, i) => {
          if (p.valeur === null) return null;
          const cx = x(i);
          const cy = y(p.valeur);
          return p.avantFinition ? (
            <rect key={i} x={cx - 4.5} y={cy - 4.5} width="9" height="9" fill={p.inferieurLQ ? "#fff" : GRIS} stroke={GRIS} strokeWidth="2" />
          ) : (
            <circle key={i} cx={cx} cy={cy} r="4.5" fill={p.inferieurLQ ? "#fff" : VERT} stroke={VERT} strokeWidth="2" />
          );
        })}
        {points.map((p, i) =>
          incline ? (
            <text key={`l${i}`} x={x(i)} y={basAxe + 14} textAnchor="end" fontSize="11" fill="#1d1d1b" transform={`rotate(-40 ${x(i)} ${basAxe + 14})`}>{texte(p)}</text>
          ) : (
            <g key={`l${i}`}>
              <text x={x(i)} y={basAxe + 16} textAnchor="middle" fontSize="11" fill="#1d1d1b">{p.libelle}</text>
              {p.sousLibelle && <text x={x(i)} y={basAxe + 30} textAnchor="middle" fontSize="10" fill="#3f4540">{p.sousLibelle}</text>}
            </g>
          ),
        )}
        {avant > 0 && (
          <g fontSize="11" fontWeight="600">
            <text x={deuxGroupes ? centre(0, iDernierAvant) : G + largeur / 2} y={yLegende} textAnchor="middle" fill={GRIS}>
              ■ Avant finition (sortie décanteur)
            </text>
            {deuxGroupes && (
              <text x={centre(iDernierAvant + 1, points.length - 1)} y={yLegende} textAnchor="middle" fill={VERT}>● Après l&apos;unité de finition</text>
            )}
          </g>
        )}
      </svg>
      <details>
        <summary>Valeurs ({unite})</summary>
        <table className="tableau-compact">
          <thead><tr><th scope="col">Prélèvement</th><th scope="col">Valeur</th><th scope="col">Devenir</th></tr></thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={i}>
                <td>{p.libelle}{p.sousLibelle ? ` (${p.sousLibelle})` : ""}{p.avantFinition ? " — sortie décanteur, avant finition" : ""}</td>
                <td>{p.valeur === null ? "—" : `${p.inferieurLQ ? "< " : ""}${nombre(p.valeur)}`}</td>
                <td>{p.avantFinition ? "Rejet (avant l'unité)" : p.recircule ? "Recirculé" : "Rejet ou à confirmer"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
