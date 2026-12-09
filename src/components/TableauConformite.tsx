import type { Ligne } from "@/lib/vue-ensemble";
import type { Volume } from "@/lib/conformite/regles";
import { concentration, dateCourte, dateLongue, flux, nombre } from "@/lib/format";
import { Voyant } from "@/components/Voyant";

const estMetal = (l: Ligne) => l.parametre.famille === "Métaux";

function vleConcentration(l: Ligne): string {
  const s = l.seuil;
  if (!s || (s.concMax === null && s.concMin === null)) return "—";
  if (s.concMin !== null && s.concMax !== null) return `${nombre(s.concMin)} – ${nombre(s.concMax)}`;
  return concentration(s.concMax, false, null, s.unite || "mg/L", estMetal(l));
}

function texteFlux(l: Ligne): string {
  if (!l.flux) return "—";
  if (l.flux.type === "pas_de_rejet") return "Pas de rejet";
  return flux(l.flux.gj, l.flux.type === "inferieur");
}

/** Résultats d'un prélèvement : concentration ET flux, voyants séparés (AP du 23/01/2023, art. 4.3.9.1). */
export function TableauConformite({
  date,
  referentiel,
  lignes,
  volume,
  nonAnalyses = [],
  avecFlux = true,
}: {
  date: string;
  referentiel: string;
  lignes: Ligne[];
  volume: Volume | null;
  nonAnalyses?: string[];
  avecFlux?: boolean;
}) {
  return (
    <div className="defilement" tabIndex={0} role="region" aria-label="Tableau de conformité, défilable horizontalement">
      <table className="conformite">
        <caption className="sr">Résultats du {dateLongue(date)} comparés au référentiel {referentiel}</caption>
        <thead>
          <tr>
            <th scope="col">Paramètre</th>
            <th scope="col">Résultat {dateCourte(date)}</th>
            <th scope="col">VLE conc.</th>
            <th scope="col">Conc.</th>
            {avecFlux && (
              <>
                <th scope="col">Flux du jour{volume ? ` (${nombre(volume.m3)} m³/j)` : ""}</th>
                <th scope="col">VLE flux</th>
                <th scope="col">Flux</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.parametre.id}>
              <th scope="row">{l.parametre.nom}</th>
              <td>
                {concentration(l.mesure.valeur, l.mesure.inferieurLQ, l.mesure.lq, l.mesure.unite, estMetal(l))}
                {l.reserves.length > 0 && <span className="reserve"> Réserve : {l.reserves.join(", ")}</span>}
              </td>
              <td>{vleConcentration(l)}</td>
              <td><Voyant etat={l.etatConcentration} /></td>
              {avecFlux && (
                <>
                  <td>{texteFlux(l)}</td>
                  <td>{l.seuil?.fluxMax != null ? flux(l.seuil.fluxMax) : "—"}</td>
                  <td><Voyant etat={l.etatFlux} /></td>
                </>
              )}
            </tr>
          ))}
          {nonAnalyses.length > 0 && (
            <tr>
              <th scope="row">{nonAnalyses.join(" · ")}</th>
              <td colSpan={avecFlux ? 6 : 3} className="note">Non analysés sur ce prélèvement</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
