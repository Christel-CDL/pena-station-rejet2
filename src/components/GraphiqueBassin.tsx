// Pluie, volume traité et niveau du bassin, en SVG rendu côté serveur.
// Mode « jour » : une colonne par jour. Mode « mois » : cumuls mensuels et niveau moyen.
import type { Colonne } from "@/lib/exploitation";
import { etiquettesVisibles, graduations } from "@/lib/graphique";
import { dateCourte, nombre } from "@/lib/format";

const L = 760;
const G = 60; // marge gauche (graduations)
const D = 16;
const HAUT = 120; // hauteur d'un panneau
const TITRE = 26; // place du titre au-dessus d'un panneau
const ECART = 18;
const AXE = 30;

type Panneau = { titre: string; unite: string; couleur: string; type: "barres" | "points"; valeurs: (number | null)[] };

export function GraphiqueBassin({ colonnes, mode, niveau = "Niveau du bassin" }: { colonnes: Colonne[]; mode: "jour" | "mois"; niveau?: string }) {
  const n = Math.max(1, colonnes.length);
  const pas = (L - G - D) / n;
  const larg = mode === "mois" ? Math.min(72, pas * 0.6) : Math.max(2, Math.min(18, pas * 0.7));
  const xc = (i: number) => G + i * pas + pas / 2;
  const panneaux: Panneau[] = [
    { titre: mode === "mois" ? "Pluie, cumul mensuel (mm)" : "Pluie (mm)", unite: "mm", couleur: "#2F7F99", type: "barres", valeurs: colonnes.map((c) => c.pluie) },
    { titre: mode === "mois" ? "Volume traité, cumul mensuel (m³)" : "Volume traité (m³)", unite: "m³", couleur: "#0B4F66", type: "barres", valeurs: colonnes.map((c) => c.volume) },
    { titre: mode === "mois" ? `${niveau}, moyenne mensuelle (cm)` : `${niveau} (cm)`, unite: "cm", couleur: "#18211F", type: "points", valeurs: colonnes.map((c) => c.hauteur) },
  ];
  const hautDe = (k: number) => TITRE + k * (HAUT + TITRE + ECART);
  const basGraphe = hautDe(panneaux.length - 1) + HAUT;
  const H = basGraphe + AXE;
  const visibles = mode === "mois" ? colonnes.map((_, i) => i) : etiquettesVisibles(colonnes.length, pas, 46);
  const description =
    colonnes.length === 0
      ? "Pas de donnée"
      : `${panneaux.map((p) => p.titre).join(", ")}, ${mode === "mois" ? "par mois" : "par jour"}, de ${colonnes[0].etiquette} à ${colonnes.at(-1)!.etiquette}`;

  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="svg-plein graphique-bassin" role="img" aria-label={description}>
      {/* Jours de recirculation constatée au passage : fond gris sur toute la hauteur. */}
      {colonnes.map((c, i) =>
        c.recirculation ? <rect key={`r-${c.cle}`} x={G + i * pas} y={TITRE} width={pas} height={basGraphe - TITRE} fill="#ECEEEA" /> : null,
      )}
      {/* Repères verticaux aux colonnes étiquetées : relient chaque date à ses barres. */}
      {visibles.map((i) => (
        <line key={`v-${i}`} x1={xc(i)} y1={TITRE} x2={xc(i)} y2={basGraphe + 4} stroke="#D5DAD7" strokeDasharray="2 3" />
      ))}
      {panneaux.map((p, k) => {
        const haut = hautDe(k);
        const bas = haut + HAUT;
        // Marge en haut quand les valeurs sont écrites au-dessus des barres ou des points (pas de chevauchement avec le titre).
        const etiquetees = mode === "mois" || (p.type === "points" && p.valeurs.filter((v) => v !== null).length <= 12);
        const grad = graduations(Math.max(0, ...p.valeurs.map((v) => v ?? 0)) * (etiquetees ? 1.18 : 1));
        const max = grad.at(-1) as number;
        const y = (v: number) => bas - (v / max) * HAUT;
        const presents = p.valeurs.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null);
        return (
          <g key={p.titre}>
            <text x={G} y={haut - 9} fontSize="13" fontWeight="600" fill="#18211F">{p.titre}</text>
            {grad.map((g) => (
              <g key={g}>
                <line x1={G} y1={y(g)} x2={L - D} y2={y(g)} stroke={g === 0 ? "#7D8784" : "#E4E8E5"} />
                <text x={G - 6} y={y(g) + 4} fontSize="11" fill="#4A5552" textAnchor="end">{nombre(g)}</text>
              </g>
            ))}
            {presents.length === 0 && (
              <text x={(G + L - D) / 2} y={haut + HAUT / 2} fontSize="12" fill="#4A5552" textAnchor="middle">Pas de donnée sur la période</text>
            )}
            {p.type === "barres"
              ? presents.map(({ v, i }) => {
                  const c = colonnes[i];
                  // Clair : valeur couvrant plusieurs jours, portée au jour du relevé (écart d'index, lecture du pluviomètre).
                  const clair = (k === 1 && c.volumeIndex) || (k === 0 && c.pluieDepuis !== null);
                  const periode = k === 0 ? (c.pluieDepuis ? ` (pluviomètre, depuis le ${dateCourte(c.pluieDepuis)})` : "") : clair && c.depuis ? ` (écart d'index depuis le ${dateCourte(c.depuis)})` : "";
                  return (
                    <g key={i}>
                      <rect x={xc(i) - larg / 2} y={y(v)} width={larg} height={Math.max(1, bas - y(v))} fill={clair ? "#9CC9D6" : p.couleur}>
                        <title>{`${c.etiquette} : ${nombre(v)} ${p.unite}${periode}${mode === "mois" ? ` (${k === 0 ? c.joursPluie : c.joursVolume} j renseignés)` : ""}`}</title>
                      </rect>
                      {mode === "mois" && (
                        <text x={xc(i)} y={y(v) - 5} fontSize="12" fill="#18211F" textAnchor="middle">{`${nombre(v)} ${p.unite}`}</text>
                      )}
                    </g>
                  );
                })
              : (
                  <>
                    {presents.length > 1 && (
                      <polyline fill="none" stroke={p.couleur} strokeWidth="1.5" points={presents.map(({ v, i }) => `${xc(i)},${y(v)}`).join(" ")} />
                    )}
                    {presents.map(({ v, i }) => (
                      <g key={i}>
                        <circle cx={xc(i)} cy={y(v)} r="4.5" fill={p.couleur}>
                          <title>{`${colonnes[i].etiquette} : ${nombre(v)} cm${mode === "mois" ? ` (moyenne de ${colonnes[i].relevesHauteur} relevé${colonnes[i].relevesHauteur > 1 ? "s" : ""})` : ""}`}</title>
                        </circle>
                        {etiquetees && (
                          <text x={xc(i)} y={y(v) - 9} fontSize="11" fill="#18211F" textAnchor="middle">{nombre(v)}</text>
                        )}
                      </g>
                    ))}
                  </>
                )}
          </g>
        );
      })}
      {/* Axe des temps : un petit trait par colonne, étiquettes espacées sans chevauchement. */}
      {mode === "jour" && pas >= 4 && colonnes.map((c, i) => <line key={`t-${c.cle}`} x1={xc(i)} y1={basGraphe} x2={xc(i)} y2={basGraphe + 4} stroke="#7D8784" />)}
      {visibles.map((i) => (
        <text key={`e-${i}`} x={xc(i)} y={basGraphe + 19} fontSize="12" fill="#18211F" textAnchor="middle">{colonnes[i]?.etiquette}</text>
      ))}
    </svg>
  );
}
