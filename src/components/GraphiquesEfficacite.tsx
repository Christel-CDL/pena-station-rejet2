// Graphiques de l'écran « Efficacité », en SVG rendu côté serveur (aucun script).
import { nombre, pourcent } from "@/lib/format";
import { ROUGE_SEUIL } from "@/components/GraphiqueSerie";
import type { SVGProps } from "react";

/** Bleus séquentiels de la maquette, du plus ancien au plus récent (contraste ≥ 3:1 pour les deux plus foncés). */
const BLEUS = ["#9CC9D6", "#3E8FA8", "#0B4F66", "#062F3D"];
export const couleurSerie = (i: number, n: number) => BLEUS[(BLEUS.length - Math.min(n, BLEUS.length) + i) % BLEUS.length];

export type Barre = { serie: string; pourcent: number | null; texte: string };
export type Groupe = { libelle: string; barres: Barre[] };

/**
 * Barres horizontales (écran Efficacité) : une ligne par paramètre, une barre par prélèvement mesuré,
 * valeur écrite au bout de la barre. Lisible quel que soit le nombre de paramètres (le libellé ne se
 * chevauche jamais) ; un prélèvement sans abattement pour ce paramètre n'a pas de barre.
 */
export function BarresHorizontales({ groupes, series, couleurs, description }: { groupes: Groupe[]; series: string[]; couleurs: string[]; description: string }) {
  const L = 560, G = 110, D = 70, HAUT = 30, BARRE = 18, ECART = 4, ESPACE = 16; // largeur proche de la carte : textes à leur taille réelle
  const largeur = L - G - D;
  const x = (p: number) => G + (Math.max(0, Math.min(100, p)) / 100) * largeur;
  const blocs: { g: Groupe; barres: Barre[]; debut: number }[] = [];
  for (const g of groupes) {
    const barres = g.barres.filter((b) => b.pourcent !== null);
    const prec = blocs.at(-1);
    const debut = prec ? prec.debut + prec.barres.length * (BARRE + ECART) - ECART + ESPACE : HAUT;
    blocs.push({ g, barres, debut });
  }
  const dernier = blocs.at(-1);
  const curseur = dernier ? dernier.debut + dernier.barres.length * (BARRE + ECART) - ECART + ESPACE : HAUT;
  const H = curseur + 4;
  return (
    <>
      <div className="legende">
        {series.map((s, i) => (
          <span key={s}><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill={couleurs[i]} /></svg>{s}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${L} ${H}`} className="svg-plein" role="img" aria-label={description}>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={x(v)} y1={HAUT - 6} x2={x(v)} y2={H - 4} stroke={v === 0 ? "#9AA4A1" : "#E4E8E5"} />
            <text x={x(v)} y={HAUT - 14} fontSize="13" fill="#4A5552" textAnchor="middle">{v} %</text>
          </g>
        ))}
        {blocs.map(({ g, barres, debut }, gi) => {
          const milieu = debut + (barres.length * (BARRE + ECART) - ECART) / 2;
          return (
            <g key={g.libelle}>
              {gi > 0 && <line x1={6} y1={debut - ESPACE / 2} x2={L - 6} y2={debut - ESPACE / 2} stroke="#EEF0EC" />}
              <text x={G - 10} y={milieu + 4} fontSize="14" fontWeight="600" fill="#18211F" textAnchor="end">{g.libelle}</text>
              {barres.map((b, i) => {
                const y0 = debut + i * (BARRE + ECART);
                const fin = x(b.pourcent as number);
                return (
                  <g key={b.serie}>
                    <rect x={G} y={y0} width={Math.max(0, fin - G)} height={BARRE} fill={couleurs[series.indexOf(b.serie)]}>
                      <title>{`${g.libelle} · ${b.serie} : ${b.texte}`}</title>
                    </rect>
                    <text x={Math.max(fin, G) + 4} y={y0 + BARRE - 4} fontSize="13" fill="#18211F">{b.texte}</text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </>
  );
}

/** Une ligne par paramètre ; sans valeur tracée, `note` est écrite à la place (ex. « < LQ », « non analysé »). */
export type LigneMaximum = { libelle: string; valeurs: { date: string; pourcent: number }[]; note?: string };

/**
 * Flux en % de la VLE (écran Flux) : une ligne par paramètre. La barre va jusqu'au flux le plus élevé de la
 * période, chaque prélèvement est un trait blanc dans la barre, et la valeur maximale est écrite au bout avec
 * sa date. Lisible quel que soit le nombre de paramètres et de prélèvements (décision du 09/12/2026) ;
 * les valeurs de chaque prélèvement sont dans le tableau « Flux journaliers ».
 */
export function BarresMaximum({ lignes, couleur, yMax = 150, reference, description }: { lignes: LigneMaximum[]; couleur: string; yMax?: number; reference: string; description: string }) {
  const L = 580, G = 160, D = 130, HAUT = 34, PAS = 28, BARRE = 16, BAS = 24;
  const largeur = L - G - D;
  const x = (p: number) => G + (Math.max(0, Math.min(yMax, p)) / yMax) * largeur;
  const H = HAUT + lignes.length * PAS + 6 + BAS;
  const graduations = Array.from({ length: Math.floor(yMax / 50) + 1 }, (_, i) => i * 50);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="svg-plein" role="img" aria-label={description}>
      {graduations.map((v) => (
        <g key={v}>
          <line x1={x(v)} y1={HAUT - 6} x2={x(v)} y2={H - BAS} stroke={v === 0 ? "#9AA4A1" : "#E4E8E5"} />
          <text x={x(v)} y={HAUT - 12} fontSize="13" fill={v === 100 ? ROUGE_SEUIL : "#4A5552"} fontWeight={v === 100 ? "600" : "400"} textAnchor="middle">{v} %</text>
        </g>
      ))}
      {lignes.map((l, i) => {
        const y0 = HAUT + i * PAS + (PAS - BARRE) / 2;
        if (l.valeurs.length === 0) {
          return (
            <g key={l.libelle}>
              <text x={G - 10} y={y0 + BARRE - 3} fontSize="14" fontWeight="600" fill="#18211F" textAnchor="end">{l.libelle}</text>
              <text x={G + 6} y={y0 + BARRE - 3} fontSize="13" fill="#5f6b66" fontStyle="italic">{l.note ?? "non analysé"}</text>
            </g>
          );
        }
        const max = l.valeurs.reduce((a, b) => (b.pourcent > a.pourcent ? b : a));
        const coupe = max.pourcent > yMax;
        return (
          <g key={l.libelle}>
            <text x={G - 10} y={y0 + BARRE - 3} fontSize="14" fontWeight="600" fill="#18211F" textAnchor="end">{l.libelle}</text>
            <rect x={G} y={y0} width={Math.max(2, x(max.pourcent) - G)} height={BARRE} fill={couleur}>
              <title>{`${l.libelle} : ${l.valeurs.map((v) => `${v.date} ${pourcent(v.pourcent)}`).join(" ; ")}`}</title>
            </rect>
            {l.valeurs.filter((v) => v !== max && v.pourcent > 0).map((v, j) => (
              <line key={j} x1={x(v.pourcent)} x2={x(v.pourcent)} y1={y0 + 2} y2={y0 + BARRE - 2} stroke="#fff" strokeWidth="2" />
            ))}
            {coupe && <path d={`M${x(yMax) + 2} ${y0} L${x(yMax) + 10} ${y0 + BARRE / 2} L${x(yMax) + 2} ${y0 + BARRE} Z`} fill={ROUGE_SEUIL} />}
            <text x={x(max.pourcent) + (coupe ? 14 : 6)} y={y0 + BARRE - 3} fontSize="13" fontWeight={max.pourcent > 100 ? "700" : "400"} fill={max.pourcent > 100 ? ROUGE_SEUIL : "#18211F"}>
              {pourcent(max.pourcent)} · {max.date}
            </text>
          </g>
        );
      })}
      <line x1={x(100)} y1={HAUT - 6} x2={x(100)} y2={H - BAS} stroke={ROUGE_SEUIL} strokeWidth="2" strokeDasharray="6 4" />
      <text x={x(100)} y={H - 6} fontSize="13" fontWeight="600" fill={ROUGE_SEUIL} textAnchor="middle">{reference}</text>
    </svg>
  );
}

export type Haltere = { libelle: string; entree: number | null; entreeLQ: boolean; sortie: number | null; sortieLQ: boolean; texte: string; miseEnRoute: boolean };
export type Repere = { valeur: number; libelle: string; couleur: string; tirets?: string };

/** Légende du graphique entrée → sortie : chaque symbole est dessiné comme dans le graphique (demande du 16/12/2026). */
export function LegendeHalteres() {
  const rond = (props: SVGProps<SVGCircleElement>) => (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6" strokeWidth="2.5" {...props} /></svg>
  );
  return (
    <div className="legende">
      <span>{rond({ fill: "#fff", stroke: "#0B4F66" })}eau brute</span>
      <span>{rond({ fill: "#0B6E8C", stroke: "#0B6E8C" })}eau traitée</span>
      <span>{rond({ fill: "#fff", stroke: "#0B6E8C", strokeDasharray: "2 2" })}eau traitée &lt; LQ (tracée à la LQ)</span>
      <span><svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true"><rect x="0.5" y="0.5" width="25" height="15" fill="#eef0ec" stroke="#c9cfc9" /></svg>mise en route</span>
    </div>
  );
}

/** Entrée → sortie par prélèvement : point creux = eau brute, point plein = eau traitée ; seuils en lignes verticales. */
export function HalteresEntreeSortie({ lignes, reperes, unite, description }: { lignes: Haltere[]; reperes: Repere[]; unite: string; description: string }) {
  const L = 640, G = 150, D = 24, HAUT = 34, PAS = 34;
  const H = HAUT + lignes.length * PAS + 30;
  const max = Math.max(1, ...lignes.flatMap((l) => [l.entree ?? 0, l.sortie ?? 0]), ...reperes.map((r) => r.valeur));
  const pas = echelle(max);
  const xMax = Math.ceil(max / pas) * pas;
  const x = (v: number) => G + (v / xMax) * (L - G - D);
  const graduations = Array.from({ length: Math.round(xMax / pas) + 1 }, (_, i) => i * pas);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="svg-plein" role="img" aria-label={description}>
      {graduations.map((v) => (
        <g key={v}>
          <line x1={x(v)} y1={HAUT - 6} x2={x(v)} y2={H - 26} stroke="#E4E8E5" />
          <text x={x(v)} y={H - 10} fontSize="11" fill="#4A5552" textAnchor="middle">{nombre(v)}</text>
        </g>
      ))}
      {/* Ordre de tracé : fonds de mise en route, puis seuils (visibles par-dessus), puis mesures. */}
      {lignes.map((l, i) =>
        l.miseEnRoute ? <rect key={`f-${l.libelle}`} x={0} y={HAUT + i * PAS + 2} width={L} height={PAS - 4} fill="#eef0ec" /> : null,
      )}
      {reperes.map((r, i) => (
        <g key={r.libelle}>
          <line x1={x(r.valeur)} y1={HAUT - 6} x2={x(r.valeur)} y2={H - 26} stroke={r.couleur} strokeWidth="2" strokeDasharray={r.tirets} />
          <text x={x(r.valeur) > L - 170 ? x(r.valeur) - 4 : x(r.valeur) + 4} y={12 + i * 12} fontSize="11" fontWeight="600" fill={r.couleur} textAnchor={x(r.valeur) > L - 170 ? "end" : "start"}>{r.libelle}</text>
        </g>
      ))}
      {lignes.map((l, i) => {
        const cy = HAUT + i * PAS + PAS / 2;
        return (
          <g key={l.libelle}>
            <text x={6} y={cy + 4} fontSize="12" fill="#18211F">{l.libelle} · {l.texte}</text>
            {l.entree !== null && l.sortie !== null && <line x1={x(l.entree)} y1={cy} x2={x(l.sortie)} y2={cy} stroke="#9AA4A1" strokeWidth="3" />}
            {l.entree !== null && (
              <circle cx={x(l.entree)} cy={cy} r="6" fill="#fff" stroke="#0B4F66" strokeWidth="2.5">
                <title>{`Eau brute ${l.libelle} : ${l.entreeLQ ? "< " : ""}${nombre(l.entree)} ${unite}`}</title>
              </circle>
            )}
            {l.sortie !== null && (
              <circle cx={x(l.sortie)} cy={cy} r="6" fill={l.sortieLQ ? "#fff" : "#0B6E8C"} stroke="#0B6E8C" strokeWidth="2.5" strokeDasharray={l.sortieLQ ? "2 2" : undefined}>
                <title>{`Eau traitée ${l.libelle} : ${l.sortieLQ ? "< " : ""}${nombre(l.sortie)} ${unite}`}</title>
              </circle>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function echelle(max: number): number {
  const brut = max / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? 10 * p;
}

export const ROUGE = ROUGE_SEUIL;
