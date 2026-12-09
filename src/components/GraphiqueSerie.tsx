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
 * Toutes les courbes d'un écran partagent les mêmes abscisses (un emplacement par prélèvement, dans l'ordre
 * des dates, décision du 09/12/2026) ; un paramètre non analysé un jour donné n'y a aucun point, et le trait
 * s'interrompt plutôt que de suggérer une valeur. Les points « avant finition » (sortie du décanteur) sont des
 * carrés gris, les points après l'unité de finition des ronds verts, sans regroupement ni séparation.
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
  const avant = points.filter((p) => p.avantFinition && p.valeur !== null).length;
  const apres = points.filter((p) => !p.avantFinition && p.valeur !== null).length;
  const emplacements = points.length;
  const pas = emplacements > 1 ? largeur / (emplacements - 1) : 0;
  const x = (i: number) => G + (emplacements > 1 ? i * pas : largeur / 2);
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

  // Tronçons : points consécutifs mesurés et de même nature ; une absence de mesure interrompt le trait.
  const troncons: { avantFinition: boolean; coords: string[] }[] = [];
  points.forEach((p, i) => {
    if (p.valeur === null) return;
    const dernier = troncons.at(-1);
    const precedent = points[i - 1];
    const suite = dernier && precedent && precedent.valeur !== null && !!precedent.avantFinition === !!p.avantFinition;
    const coord = `${x(i)},${y(p.valeur)}`;
    if (suite) dernier.coords.push(coord);
    else troncons.push({ avantFinition: !!p.avantFinition, coords: [coord] });
  });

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
        {lignes.filter((l) => l.valeur <= yMax).map((l) => (
          <g key={l.libelle}>
            {/* Seuils en rouge (demande de Christel, 08/12/2026) pour les distinguer de la courbe. */}
            <line x1={G} x2={L - D} y1={y(l.valeur)} y2={y(l.valeur)} stroke={ROUGE_SEUIL} strokeWidth="2" strokeDasharray={l.tirets ? "6 4" : undefined} />
            <text x={L - D - 4} y={y(l.valeur) - 5} textAnchor="end" fontSize="11" fontWeight="600" fill={ROUGE_SEUIL}>{l.libelle}</text>
          </g>
        ))}
        {troncons.filter((t) => t.coords.length > 1).map((t, i) => (
          <polyline key={`t${i}`} points={t.coords.join(" ")} fill="none" stroke={t.avantFinition ? GRIS : VERT} strokeWidth="2" strokeDasharray={t.avantFinition ? "5 3" : undefined} />
        ))}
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
            <text x={G} y={yLegende} fill={GRIS}>■ Avant finition (sortie décanteur)</text>
            {apres > 0 && <text x={G + 230} y={yLegende} fill={VERT}>● Après l&apos;unité de finition</text>}
          </g>
        )}
      </svg>
      <details>
        <summary>Valeurs ({unite})</summary>
        <table className="tableau-compact">
          <thead><tr><th scope="col">Prélèvement</th><th scope="col">Valeur</th><th scope="col">Devenir</th></tr></thead>
          <tbody>
            {points.filter((p) => p.valeur !== null).map((p, i) => (
              <tr key={i}>
                <td>{p.libelle}{p.sousLibelle ? ` (${p.sousLibelle})` : ""}{p.avantFinition ? " — sortie décanteur, avant finition" : ""}</td>
                <td>{`${p.inferieurLQ ? "< " : ""}${nombre(p.valeur as number)}`}</td>
                <td>{p.avantFinition ? "Rejet (avant l'unité)" : p.recircule ? "Recirculé" : "Rejet ou à confirmer"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
