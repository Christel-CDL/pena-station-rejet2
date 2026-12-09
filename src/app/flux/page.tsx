import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { lireMeteo } from "@/lib/airtable/exploitation";
import { lireReleves } from "@/lib/airtable/releves";
import { decalerJours } from "@/lib/saisie-regles";
import { colonnesJours, colonnesMois, construireJours, dernierIndex } from "@/lib/exploitation";
import { referentielDepuisCle } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import { construireFlux, regrouper, type CelluleFlux, type DonneesFlux } from "@/lib/flux";
import { libelleDevenir } from "@/lib/resultats";
import { dateCourte, dateLongue, flux as texteGj, nombre, pourcent } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { Legende, Voyant } from "@/components/Voyant";
import { BarresAbattement } from "@/components/GraphiquesEfficacite";
import { GraphiqueBassin } from "@/components/GraphiqueBassin";

/** Premier jour de la mise en route (17/11/2026) : début de la période par défaut du graphique du bassin. */
const DEBUT_MISE_EN_ROUTE = "2026-11-17";
const PERIODES = { route: "Depuis la mise en route (par mois)", "30j": "30 derniers jours", "90j": "90 derniers jours" } as const;
type Periode = keyof typeof PERIODES;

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
  const periode: Periode = (param("periode") as Periode) in PERIODES ? (param("periode") as Periode) : "route";
  const aujourdhui = maintenantParis().date;

  let f: DonneesFlux;
  let meteo, tousReleves;
  try {
    const [mesures, m, r] = await Promise.all([lireMesures(), lireMeteo(), lireReleves()]);
    f = construireFlux(mesures, referentiel, apercu);
    meteo = m;
    tousReleves = r;
  } catch (e) {
    console.error("[flux] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Flux" referentiel={referentiel} parametresUrl={parametresUrl} />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const lien = (changes: Record<string, string>) => {
    const q = new URLSearchParams({ ...(param("ref") ? { ref: param("ref") as string } : {}), ...(apercu ? { apercu: "1" } : {}), ...(periode !== "route" ? { periode } : {}), ...changes });
    for (const [k, v] of [...q.entries()]) if (v === "" || (k === "periode" && v === "route")) q.delete(k);
    return `?${q}`;
  };
  const lienApercu = lien({ apercu: apercu ? "" : "1" });

  // Le niveau relevé est la hauteur d'eau indiquée par SOLREM (sondes de niveau), prise telle quelle : aucune
  // soustraction à la hauteur du bassin (vérification de C. Lacome, 09/12/2026).
  const libelleNiveau = "Hauteur d'eau dans le bassin";

  // Bassin : relevés validés par CDL seulement, sauf aperçu administratrice (même règle que les analyses).
  const releves = tousReleves.filter((r) => r.valide || apercu);
  const relevesNonValides = tousReleves.filter((r) => !r.valide).length;
  const debut = periode === "route" ? DEBUT_MISE_EN_ROUTE : decalerJours(aujourdhui, periode === "30j" ? -29 : -89);
  const jours = construireJours(meteo, releves, debut, aujourdhui);
  const colonnes = periode === "route" ? colonnesMois(jours) : colonnesJours(jours);
  const avecDonnees = colonnes.filter((c) => c.pluie !== null || c.volume !== null || c.hauteur !== null || c.recirculation);
  const index = dernierIndex(releves);
  const niveau = [...releves].filter((r) => r.hauteur !== null).sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure)).at(-1);
  const meteoDuJour = [...meteo].filter((m) => m.date <= aujourdhui).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const pluie7j = meteo.filter((m) => m.date > decalerJours(aujourdhui, -7) && m.date <= aujourdhui);
  const cumul7j = pluie7j.reduce((s, m) => s + (m.pluieSite ?? m.pluieMerignac ?? 0), 0);

  // Graphiques : prélèvements avec rejet (ou devenir à confirmer) seulement ; flux quantifiés en % de la VLE flux.
  // L'unité de finition et la référence « avant finition » (sortie du décanteur) ont chacune leur graphique.
  const barres = (lignes: typeof f.lignes) => {
    const series = lignes.map((l) => `${l.libelle}${l.volume ? ` · ${nombre(l.volume.m3)} m³/j` : ""}${l.aConfirmer ? " (à confirmer)" : ""}`);
    const groupes = f.colonnes
      .map((c) => ({
        libelle: c.parametre.symbole || c.parametre.nom,
        barres: lignes.map((l, i) => {
          const cel = l.cellules.get(c.parametre.id);
          const quantifie = cel?.flux?.type === "valeur" && cel.pourcent !== null;
          const texte = !cel || cel.pourcent === null ? "—" : `${cel.flux?.type === "inferieur" ? "< " : ""}${pourcent(cel.pourcent)}`;
          return { serie: series[i], pourcent: quantifie ? cel!.pourcent : null, texte };
        }),
      }))
      .filter((g) => g.barres.some((b) => b.pourcent !== null));
    return { series, groupes };
  };
  const { series, groupes } = barres(f.lignes.filter((l) => !l.recircule && !l.avantFinition));
  const reference = barres(f.lignes.filter((l) => l.avantFinition));
  // Gris du plus clair au plus foncé (référence « avant finition », comme dans l'écran Résultats).
  const GRIS = ["#aab2ae", "#8a938e", "#6b7570", "#4f5853", "#363d39", "#1f2421"];
  const grisSerie = (i: number, n: number) => GRIS[(GRIS.length - Math.min(n, GRIS.length) + i) % GRIS.length];
  // Échelle fixe plafonnée à 150 % (demande du 09/12/2026) : les barres restent lisibles ; une barre au-delà est tronquée et marquée ▲.
  const yMax = 150;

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
              {apercu ? "Masquer les données non validées" : `Aperçu : inclure les données non validées (${f.nonValides} analyse${f.nonValides > 1 ? "s" : ""}, ${relevesNonValides} relevé${relevesNonValides > 1 ? "s" : ""})`}
            </Link>
          </p>
        )}
        {apercu && <p className="alerte">Aperçu administratrice : les analyses et relevés non validés sont inclus.</p>}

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
                <h2 id="g-flux">Après l&apos;unité de finition : flux du jour en % de la {COURT[referentiel]}</h2>
                <p className="carte-note">
                  Au-dessus de 100 % : non conforme en flux. Eaux recirculées : pas de rejet, donc ni flux ni conformité ; elles ne figurent pas ici.
                  Flux inférieurs à la limite de quantification : pas de barre, valeur « &lt; » écrite sous le paramètre.
                  Échelle limitée à 150 % : une barre qui dépasse est coupée et marquée ▲ ; sa valeur exacte est écrite sous le paramètre.
                </p>
                {groupes.length === 0 ? (
                  <p className="vide">Aucun flux quantifié sur un prélèvement de l&apos;unité avec rejet.</p>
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

              {reference.groupes.length > 0 && (
                <section className="carte" aria-labelledby="g-flux-ref">
                  <h2 id="g-flux-ref">Référence avant finition : sortie du décanteur, en % de la {COURT[referentiel]}</h2>
                  <p className="carte-note">
                    Campagnes d&apos;autosurveillance LPL de 2026 en sortie du décanteur lamellaire, avant l&apos;unité de finition : bilans 24 h,
                    volume rejeté mesuré. Elles ne jugent pas l&apos;unité ; elles montrent le rejet avant sa mise en service.
                  </p>
                  <BarresAbattement
                    groupes={reference.groupes}
                    series={reference.series}
                    couleurs={reference.series.map((_, i) => grisSerie(i, reference.series.length))}
                    yMax={yMax}
                    reference={`100 % de la ${COURT[referentiel]}`}
                    description={`Référence avant finition, flux du jour en pourcentage de la ${COURT[referentiel]}, campagnes ${reference.series.join(", ")}`}
                  />
                </section>
              )}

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
                        <tr key={l.prelevement.id} className={l.avantFinition ? "ligne-avant-finition" : undefined}>
                          <th scope="row">{l.libelle}{!l.prelevement.valide && <span className="reserve"> non validé</span>}</th>
                          <td>{l.prelevement.debitM3h === null ? "—" : `${nombre(l.prelevement.debitM3h)} m³/h`}</td>
                          <td>
                            {l.volume ? `${nombre(l.volume.m3)} m³` : "—"}
                            {l.volume?.methode === "debit_x_24h" && <span className="unite"> (débit × 24 h)</span>}
                          </td>
                          {f.colonnes.map((c) => <Cellule key={c.parametre.id} c={l.cellules.get(c.parametre.id)} />)}
                          <td>{l.debitMax ? `${nombre(l.debitMax.m3h)} m³/h (${l.debitMax.parametre.toLowerCase()})` : "—"}</td>
                          <td>{l.avantFinition ? "Oui · sortie décanteur, avant finition" : libelleDevenir(l.prelevement.devenir)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="carte-note">
                « &lt; » : concentration inférieure à la limite de quantification, flux calculé avec la LQ (jamais 0) ; conforme si ce majorant respecte la VLE, sinon non interprétable.
                Débit maximal conseillé = VLE flux ÷ concentration ÷ 24 h, pour le paramètre le plus limitant (référentiel choisi).
                Sur fond beige : référence avant finition (sortie du décanteur, campagnes LPL de 2026, volume mesuré sur 24 h), sans débit conseillé.
              </p>
            </section>
          </>
        )}
        <section className="bloc" aria-labelledby="t-bassin">
          <div className="bloc-titre">
            <h2 id="t-bassin">Pluie, volume traité et niveau du bassin</h2>
            <nav aria-label="Période du graphique" className="filtre filtres">
              {(Object.keys(PERIODES) as Periode[]).map((p) => (
                <Link key={p} href={`${lien({ periode: p })}#t-bassin`} className="pastille" aria-current={p === periode ? "true" : undefined}>{PERIODES[p]}</Link>
              ))}
            </nav>
          </div>
          <div className="cartes cartes-compactes">
            <section className="carte">
              <h3>Volume traité cumulé</h3>
              <p className="chiffre">{index ? `${nombre(index.index)} m³` : "—"}</p>
              <p className="note">{index ? `Index du compteur au ${dateLongue(index.date)}.` : "Aucun index de compteur validé."}</p>
            </section>
            <section className="carte">
              <h3>Niveau du bassin</h3>
              <p className="chiffre">{niveau ? `${nombre(niveau.hauteur as number)} cm d'eau` : "—"}</p>
              <p className="note">
                {niveau ? `Relevé du ${dateLongue(niveau.date)}${niveau.heure ? ` à ${niveau.heure}` : ""}. ` : "Aucun relevé validé. "}
                Hauteur d&apos;eau indiquée par SOLREM (sondes de niveau, ou pige si elle est installée).
              </p>
            </section>
            <section className="carte">
              <h3>Pluie sur 7 jours</h3>
              <p className="chiffre">{pluie7j.length > 0 ? `${nombre(cumul7j)} mm` : "—"}</p>
              <p className="note">Pluviomètre du site s&apos;il est renseigné, sinon station Météo-France de Mérignac (33281001).</p>
            </section>
            <section className="carte">
              <h3>Prévisions</h3>
              <p className="chiffre">
                {meteoDuJour && meteoDuJour.previsions.some((p) => p !== null)
                  ? meteoDuJour.previsions.map((p) => (p === null ? "—" : `${nombre(p)}`)).join(" · ") + " mm"
                  : "—"}
              </p>
              <p className="note">{meteoDuJour ? `J+1 · J+2 · J+3, au ${dateLongue(meteoDuJour.date)}.` : "Aucune donnée météo."}</p>
            </section>
          </div>
          <p className="explication">
            {periode === "route"
              ? "Depuis la mise en route, une colonne par mois : pluie et volume traité cumulés sur le mois, niveau du bassin moyenné sur les relevés du mois. "
              : "Une colonne par jour. Fond gris : recirculation constatée au passage. Volume en bleu clair : écart d'index couvrant plusieurs jours, porté au jour du relevé. "}
            Sources : relevés de passage validés (volume du jour, à défaut écart d&apos;index du compteur avec le relevé précédent ; niveau du bassin) et table MÉTÉO.
            Le pluviomètre, les débitmètres et le raccordement des sondes de niveau à l&apos;application (phase 2) prendront le relais.
          </p>
          <div className="graphique-exploitation"><GraphiqueBassin colonnes={colonnes} mode={periode === "route" ? "mois" : "jour"} niveau={libelleNiveau} /></div>
          <details>
            <summary>Valeurs du graphique ({avecDonnees.length} {periode === "route" ? "mois" : `jour${avecDonnees.length > 1 ? "s" : ""}`} renseigné{avecDonnees.length > 1 ? "s" : ""})</summary>
            <div className="defilement" tabIndex={0} role="region" aria-label="Valeurs du graphique">
              <table className="conformite resultats">
                <thead>
                  <tr>
                    <th scope="col">{periode === "route" ? "Mois" : "Date"}</th>
                    <th scope="col">{periode === "route" ? "Pluie cumulée" : "Pluie"}</th>
                    <th scope="col">{periode === "route" ? "Volume traité cumulé" : "Volume traité"}</th>
                    <th scope="col">{periode === "route" ? `${libelleNiveau} (moyenne)` : libelleNiveau}</th>
                    {periode !== "route" && <th scope="col">État du rejet</th>}
                  </tr>
                </thead>
                <tbody>
                  {avecDonnees.map((c) => {
                    const j = jours.find((x) => x.date === c.cle);
                    return (
                      <tr key={c.cle}>
                        <th scope="row">{c.etiquette}</th>
                        <td>
                          {c.pluie === null ? "—" : `${nombre(c.pluie)} mm`}
                          {periode === "route" ? <span className="unite"> ({c.joursPluie} j)</span> : j?.pluieSource === "merignac" ? <span className="unite"> (Mérignac)</span> : null}
                        </td>
                        <td>
                          {c.volume === null ? "—" : `${nombre(c.volume)} m³`}
                          {periode === "route" && c.volume !== null && <span className="unite"> ({c.joursVolume} j)</span>}
                          {periode !== "route" && j?.volumeSource === "index" && <span className="unite">{j.depuis ? ` (index, depuis le ${dateCourte(j.depuis)})` : " (index)"}</span>}
                        </td>
                        <td>
                          {c.hauteur === null ? "—" : `${nombre(c.hauteur)} cm`}
                          {periode === "route" && c.hauteur !== null && <span className="unite"> ({c.relevesHauteur} relevé{c.relevesHauteur > 1 ? "s" : ""})</span>}
                        </td>
                        {periode !== "route" && <td>{j?.etat || "—"}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      </main>
    </>
  );
}
