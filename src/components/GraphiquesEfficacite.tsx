// Graphiques de l'écran « Efficacité », en SVG rendu côté serveur (aucun script).
import { nombre } from "@/lib/format";
import { ROUGE_SEUIL } from "@/components/GraphiqueSerie";

/** Bleus séquentiels de la maquette, du plus ancien au plus récent (contraste ≥ 3:1 pour les deux plus foncés). */
const BLEUS = ["#9CC9D6", "#3E8FA8", "#0B4F66", "#062F3D"];
export const couleurSerie = (i: number, n: number) => BLEUS[(BLEUS.length - Math.min(n, BLEUS.length) + i) % BLEUS.length];

export type Barre = { serie: string; pourcent: number | null; texte: string };
export type Groupe = { libelle: string; barres: Barre[] };

/** Barres groupées : abattement (%) par paramètre, une barre par prélèvement. Un abattement négatif est posé à 0 et écrit tel quel. */
export function BarresAbattement({
  groupes,
  series,
  description,
  yMax = 100,
  reference,
  couleurs,
}: {
  groupes: Groupe[];
  series: string[];
  couleurs?: string[]; // une couleur par série (sinon les bleus séquentiels)
  description: string;
  yMax?: number; // haut de l'échelle (%), 100 pour l'abattement
  reference?: string; // libellé de la ligne rouge à 100 % (VLE)
}) {
  const L = 640, G = 50, D = 10, HAUT = 20, BASE = 200;
  const hauteur = BASE - HAUT;
  const largeurGroupe = (L - G - D) / Math.max(1, groupes.length);
  const larg = Math.min(30, (largeurGroupe - 16) / Math.max(1, series.length));
  const y = (p: number) => BASE - (Math.max(0, Math.min(yMax, p)) / yMax) * hauteur;
  const couleur = (i: number) => couleurs?.[i] ?? couleurSerie(i, series.length);
  const graduations = reference ? Array.from({ length: Math.floor(yMax / 50) }, (_, i) => (i + 1) * 50) : [yMax / 2, yMax];
  return (
    <>
      <div className="legende">
        {series.map((s, i) => (
          <span key={s}><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill={couleur(i)} /></svg>{s}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${L} 244`} className="svg-plein" role="img" aria-label={description}>
        <line x1={G} y1={BASE} x2={L - D} y2={BASE} stroke="#9AA4A1" />
        {graduations.map((v) => (
          <g key={v}>
            <line x1={G} y1={y(v)} x2={L - D} y2={y(v)} stroke="#E4E8E5" />
            <text x={G - 6} y={y(v) + 4} fontSize="11" fill="#4A5552" textAnchor="end">{v}{reference ? " %" : ""}</text>
          </g>
        ))}
        <text x={G - 6} y={BASE + 4} fontSize="11" fill="#4A5552" textAnchor="end">0</text>
        {reference && (
          <g>
            <line x1={G} y1={y(100)} x2={L - D} y2={y(100)} stroke={ROUGE_SEUIL} strokeWidth="2" strokeDasharray="6 4" />
            <text x={L - D} y={y(100) - 5} fontSize="11" fontWeight="600" fill={ROUGE_SEUIL} textAnchor="end">{reference}</text>
          </g>
        )}
        {groupes.map((g, gi) => {
          const x0 = G + gi * largeurGroupe + (largeurGroupe - larg * g.barres.length - 6 * (g.barres.length - 1)) / 2;
          const centre = G + gi * largeurGroupe + largeurGroupe / 2;
          return (
            <g key={g.libelle}>
              {g.barres.map((b, i) =>
                b.pourcent === null ? null : (
                  <g key={b.serie}>
                    <rect x={x0 + i * (larg + 6)} y={y(b.pourcent)} width={larg} height={BASE - y(b.pourcent)} fill={couleur(series.indexOf(b.serie))}>
                      <title>{`${g.libelle} · ${b.serie} : ${b.texte}`}</title>
                    </rect>
                    {b.pourcent > yMax && (
                      <path d={`M${x0 + i * (larg + 6)} ${HAUT - 3} L${x0 + i * (larg + 6) + larg / 2} ${HAUT - 13} L${x0 + i * (larg + 6) + larg} ${HAUT - 3} Z`} fill={ROUGE_SEUIL}>
                        <title>{`${g.libelle} · ${b.serie} : ${b.texte} (au-delà de l'échelle)`}</title>
                      </path>
                    )}
                  </g>
                ),
              )}
              <text x={centre} y={BASE + 20} fontSize="12" fontWeight="600" fill="#18211F" textAnchor="middle">{g.libelle}</text>
              <text x={centre} y={BASE + 36} fontSize="11" fill="#3f4540" textAnchor="middle">{g.barres.map((b) => b.texte.replace(" %", "")).join(" · ")}</text>
            </g>
          );
        })}
      </svg>
    </>
  );
}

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

export type Haltere = { libelle: string; entree: number | null; entreeLQ: boolean; sortie: number | null; sortieLQ: boolean; texte: string; miseEnRoute: boolean };
export type Repere = { valeur: number; libelle: string; couleur: string; tirets?: string };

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
