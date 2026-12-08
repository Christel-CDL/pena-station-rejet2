import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { referentielDepuisCle } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import { construireFlux, regrouper, type CelluleFlux, type DonneesFlux } from "@/lib/flux";
import { libelleDevenir } from "@/lib/resultats";
import { dateCourte, flux as texteGj, nombre, pourcent } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { CommentairesAnalyse } from "@/components/CommentairesAnalyse";
import { Legende, Voyant } from "@/components/Voyant";
import { BarresAbattement } from "@/components/GraphiquesEfficacite";

const COURT = { "VLE en vigueur": "VLE flux en vigueur", "VLE au 01/01/2027": "VLE flux 2027", "Proposition Antea vA": "Antea vA" } as const;

function Cellule({ c }: { c: CelluleFlux | undefined }) {
  if (!c || !c.flux) return <td>—</td>;
  if (c.flux.type === "pas_de_rejet") return <td>Pas de rejet</td>;
  const depasse = c.etat === "non_conforme";
  return (
    <td className={depasse ? "depasse" : undefined}>
      <span className="cellule-voyant"><Voyant etat={c.etat} /> {texteGj(c.flux.gj, c.flux.type === "inferieur")}</span>
    </td>
  );
}

export default async function FluxPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const referentiel = referentielDepuisCle(param("ref"), maintenantParis().date);
  const peutValider = can(utilisateur.role, "valider_prelevement");
  const apercu = peutValider && param("apercu") === "1";
  const parametresUrl: Record<string, string> = apercu ? { apercu: "1" } : {};

  let f: DonneesFlux;
  try {
    f = construireFlux(await lireMesures(), referentiel, apercu);
  } catch (e) {
    console.error("[flux] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Flux" referentiel={referentiel} parametresUrl={parametresUrl} />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const lienApercu = `?${new URLSearchParams({ ...(param("ref") ? { ref: param("ref") as string } : {}), ...(apercu ? {} : { apercu: "1" }) })}`;

  // Graphique : prélèvements avec rejet (ou devenir à confirmer) seulement ; flux quantifiés en % de la VLE flux.
  const rejetes = f.lignes.filter((l) => !l.recircule);
  const series = rejetes.map((l) => `${l.libelle}${l.volume ? ` · ${nombre(l.volume.m3)} m³/j` : ""}${l.aConfirmer ? " (à confirmer)" : ""}`);
  const groupes = f.colonnes
    .map((c) => ({
      libelle: c.parametre.symbole || c.parametre.nom,
      barres: rejetes.map((l, i) => {
        const cel = l.cellules.get(c.parametre.id);
        const quantifie = cel?.flux?.type === "valeur" && cel.pourcent !== null;
        const texte = !cel || cel.pourcent === null ? "—" : `${cel.flux?.type === "inferieur" ? "< " : ""}${pourcent(cel.pourcent)}`;
        return { serie: series[i], pourcent: quantifie ? cel!.pourcent : null, texte };
      }),
    }))
    .filter((g) => g.barres.some((b) => b.pourcent !== null));
  const maxPourcent = Math.max(100, ...groupes.flatMap((g) => g.barres.map((b) => b.pourcent ?? 0)));
  const yMax = Math.ceil((maxPourcent * 1.1) / 100) * 100;

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Flux" referentiel={referentiel} parametresUrl={parametresUrl} />
      <main className="tableau">
        <h1 className="titre-page">Conformité en flux</h1>
        <p className="explication">
          Flux du jour = concentration × volume du jour. Tant qu&apos;il n&apos;y a pas de débitmètre, volume du jour = débit de traitement lors de la mesure × 24 h ;
          dès que le volume réellement rejeté sur 24 h est connu, il le remplace. VLE en flux : valeurs de l&apos;AP du 23/01/2023 pour le rejet 2
          (débit de référence 1 012,17 m³/j), sans recalcul.
        </p>
        {peutValider && (
          <p className="filtre">
            <Link href={lienApercu} className="pastille" aria-current={apercu ? "true" : undefined}>
              {apercu ? "Masquer les analyses non validées" : `Aperçu : inclure les analyses non validées (${f.nonValides})`}
            </Link>
          </p>
        )}
        {apercu && <p className="alerte">Aperçu administratrice : les analyses non validées sont incluses.</p>}

        {f.colonnes.length === 0 ? (
          <p className="alerte">
            {referentiel === "Proposition Antea vA"
              ? "La proposition Antea vA ne comporte pas de VLE en flux : choisissez « VLE en vigueur » ou « VLE au 01/01/2027 »."
              : "Aucune analyse validée ne porte sur un paramètre doté d'une VLE en flux."}
          </p>
        ) : (
          <>
            <div className="grille-courbes">
              <section className="carte" aria-labelledby="g-flux">
                <h2 id="g-flux">Flux du jour en % de la {COURT[referentiel]}</h2>
                <p className="carte-note">
                  Au-dessus de 100 % : non conforme en flux. Eaux recirculées : pas de rejet, donc ni flux ni conformité ; elles ne figurent pas ici.
                  Flux inférieurs à la limite de quantification : pas de barre, valeur « &lt; » écrite sous le paramètre.
                </p>
                {groupes.length === 0 ? (
                  <p className="vide">Aucun flux quantifié sur un prélèvement avec rejet.</p>
                ) : (
                  <BarresAbattement
                    groupes={groupes}
                    series={series}
                    yMax={yMax}
                    reference={`100 % de la ${COURT[referentiel]}`}
                    description={`Flux du jour en pourcentage de la ${COURT[referentiel]}, prélèvements ${series.join(", ")}`}
                  />
                )}
              </section>

              <section className="carte" aria-labelledby="t-regles">
                <h2 id="t-regles">Ce qui s&apos;applique</h2>
                <div className="regle">
                  <p>
                    « L&apos;exploitant est tenu de respecter […] les valeurs limites en concentration <strong>et</strong> flux ci-après définies. »
                    Un flux conforme ne rend pas conforme une concentration dépassée. <em>AP du 23/01/2023, art. 4.3.9.1.</em>
                  </p>
                  <p>
                    « Quelle que soit la méthode d&apos;échantillonnage retenue, les valeurs limites du présent arrêté s&apos;appliquent. »
                    Rejet 2 : prélèvement 24 h asservi au débit ; débit journalier, MES, DCO et métaux suivis chaque mois. <em>AP, art. 9.2.4.</em>
                  </p>
                </div>
                <p className="carte-note">
                  Règles de l&apos;application : eaux recirculées → pas de rejet, aucune conformité jugée (08/12/2026).
                  Devenir « à confirmer » → flux calculé comme si les eaux avaient été rejetées, par prudence.
                  Le débit maximal conseillé est une proposition : l&apos;application ne commande pas les pompes.
                </p>
              </section>
            </div>

            <section aria-labelledby="t-flux" className="bloc">
              <h2 id="t-flux">Flux journaliers</h2>
              <Legende />
              <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-flux">
                <table className="conformite resultats">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Débit</th>
                      <th scope="col">Volume du jour</th>
                      {f.colonnes.map((c) => (
                        <th key={c.parametre.id} scope="col">
                          {c.parametre.symbole || c.parametre.nom}<span className="unite"> VLE {texteGj(c.seuil.fluxMax)}</span>
                        </th>
                      ))}
                      <th scope="col">Débit max conseillé</th>
                      <th scope="col">Rejet au milieu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regrouper(f.lignes).map((g) => {
                      if (g.type === "recircule") {
                        const debits = [...new Set(g.lignes.map((l) => l.prelevement.debitM3h).filter((d): d is number => d !== null))].sort((a, b) => a - b);
                        const premier = g.lignes[0];
                        const dernier = g.lignes.at(-1)!;
                        return (
                          <tr key={premier.prelevement.id} className="ligne-recirculee">
                            <th scope="row">{g.lignes.length === 1 ? premier.libelle : `${dateCourte(premier.prelevement.date)} – ${dateCourte(dernier.prelevement.date)}`}</th>
                            <td>{debits.length === 0 ? "—" : `${debits.map(nombre).join(" – ")} m³/h`}</td>
                            <td>—</td>
                            <td colSpan={f.colonnes.length + 1}>Pas de rejet : eaux recirculées vers le bassin ({g.lignes.length} prélèvement{g.lignes.length > 1 ? "s" : ""})</td>
                            <td>{libelleDevenir(premier.prelevement.devenir)}</td>
                          </tr>
                        );
                      }
                      const l = g.ligne;
                      return (
                        <tr key={l.prelevement.id}>
                          <th scope="row">{l.libelle}{!l.prelevement.valide && <span className="reserve"> non validé</span>}</th>
                          <td>{l.prelevement.debitM3h === null ? "—" : `${nombre(l.prelevement.debitM3h)} m³/h`}</td>
                          <td>
                            {l.volume ? `${nombre(l.volume.m3)} m³` : "—"}
                            {l.volume?.methode === "debit_x_24h" && <span className="unite"> (débit × 24 h)</span>}
                          </td>
                          {f.colonnes.map((c) => <Cellule key={c.parametre.id} c={l.cellules.get(c.parametre.id)} />)}
                          <td>{l.debitMax ? `${nombre(l.debitMax.m3h)} m³/h (${l.debitMax.parametre.toLowerCase()})` : "—"}</td>
                          <td>{libelleDevenir(l.prelevement.devenir)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="carte-note">
                « &lt; » : concentration inférieure à la limite de quantification, flux calculé avec la LQ (jamais 0) ; conforme si ce majorant respecte la VLE, sinon non interprétable.
                Débit maximal conseillé = VLE flux ÷ concentration ÷ 24 h, pour le paramètre le plus limitant (référentiel choisi).
              </p>
            </section>
          </>
        )}
        <CommentairesAnalyse ecran="Flux" utilisateur={utilisateur} />
      </main>
    </>
  );
}
