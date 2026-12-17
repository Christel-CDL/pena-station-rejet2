import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { DEBIT_CALCUL_ANTEA_M3H } from "@/lib/airtable/mesures-regles";
import { lireMeteo } from "@/lib/airtable/exploitation";
import { lireReleves } from "@/lib/airtable/releves";
import { decalerJours } from "@/lib/saisie-regles";
import { colonnesJours, colonnesMois, construireJours, dernierIndex } from "@/lib/exploitation";
import { referentielDepuisCle } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import { construireFlux, regrouper, type CelluleFlux, type DonneesFlux } from "@/lib/flux";
import { libelleDevenir } from "@/lib/resultats";
import { dateCourte, dateLongue, flux as texteGj, nombre } from "@/lib/format";
import { methodeVolume } from "@/lib/volume-compteur";
import { EnTete } from "@/components/EnTete";
import { Legende, Voyant } from "@/components/Voyant";
import { BarresMaximum, type LigneMaximum } from "@/components/GraphiquesEfficacite";
import { GraphiqueBassin } from "@/components/GraphiqueBassin";

/** Premier jour de la mise en route (17/11/2026) : début de la période par défaut du graphique du bassin. */
const DEBUT_MISE_EN_ROUTE = "2026-11-17";
const PERIODES = { route: "Depuis la mise en route (par mois)", "30j": "30 derniers jours", "90j": "90 derniers jours" } as const;
type Periode = keyof typeof PERIODES;

const COURT = { "VLE en vigueur": "VLE flux en vigueur", "VLE au 01/01/2027": "VLE flux 2027", "Proposition Antea vA": "VLE flux Antea vA (non validée)" } as const;

/** Débit de référence de l'AP pour le rejet 2 (art. 4.3.9.1, colonne « BV4a ») : base des VLE flux en vigueur et 2027. */
const DEBIT_REFERENCE_AP_M3J = 1012.17;

/**
 * Débit pris pour le calcul des VLE flux du référentiel choisi, affiché à droite du bouton d'aperçu
 * (demandes du 10/12/2026 et du 16/12/2026) : débit de référence de l'AP pour les VLE en vigueur et 2027,
 * débit de calcul retenu pour la proposition Antea vA.
 */
function DebitCalcul({ referentiel }: { referentiel: keyof typeof COURT }) {
  if (referentiel === "Proposition Antea vA") {
    return (
      <span className="variable-calcul" title="VLE flux Antea vA = concentration × débit de calcul × 24 h. Antea a calculé sur 32,7 m³/h ; 32 m³/h retenus par prudence. Ce débit fixe la limite ; le flux rejeté est calculé avec le volume réel du jour du prélèvement.">
        VLE flux Antea calculées sur <strong>{nombre(DEBIT_CALCUL_ANTEA_M3H)} m³/h</strong> ({nombre(DEBIT_CALCUL_ANTEA_M3H * 24)} m³/j ; 32,7 arrondi par prudence). Le flux rejeté, lui, se calcule avec le volume réel du jour.
      </span>
    );
  }
  return (
    <span className="variable-calcul" title="Les VLE flux sont celles de l'arrêté, sans recalcul par l'application. Ce débit fixe la limite ; le flux rejeté est calculé avec le volume réel du jour du prélèvement.">
      VLE flux de l&apos;AP fixées sur un débit de référence de <strong>{DEBIT_REFERENCE_AP_M3J.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} m³/j</strong> (soit {nombre(DEBIT_REFERENCE_AP_M3J / 24)} m³/h ; AP du 23/01/2023, art. 4.3.9.1, rejet 2). Le flux rejeté, lui, se calcule avec le volume réel du jour.
    </span>
  );
}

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
  const releves = tousReleves.filter((r) => r.retenu || apercu);
  const relevesNonValides = tousReleves.filter((r) => !r.retenu).length;
  const debut = periode === "route" ? DEBUT_MISE_EN_ROUTE : decalerJours(aujourdhui, periode === "30j" ? -29 : -89);
  const jours = construireJours(meteo, releves, debut, aujourdhui);
  const colonnes = periode === "route" ? colonnesMois(jours) : colonnesJours(jours);
  const avecDonnees = colonnes.filter((c) => c.pluie !== null || c.volume !== null || c.hauteur !== null || c.recirculation);
  const index = dernierIndex(releves);
  const niveau = [...releves].filter((r) => r.hauteur !== null).sort((a, b) => a.date.localeCompare(b.date) || a.heure.localeCompare(b.heure)).at(-1);
  // Dernière prévision enregistrée dans MÉTÉO (la journée même s'y ajoute depuis le 17/12/2026).
  const meteoDuJour = [...meteo]
    .filter((m) => m.date <= aujourdhui && ((m.previsionJour ?? null) !== null || m.previsions.some((p) => p !== null)))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const previsionsDuJour = meteoDuJour ? [...((meteoDuJour.previsionJour ?? null) !== null ? [meteoDuJour.previsionJour as number] : []), ...meteoDuJour.previsions] : null;
  // Pluie des 7 derniers jours : mêmes règles que le graphique (pluviomètre, sinon MÉTÉO) ; un jour sans valeur ne compte pas 0.
  const pluie7j = construireJours(meteo, releves, decalerJours(aujourdhui, -6), aujourdhui).filter((j) => j.pluie !== null);
  const cumul7j = pluie7j.reduce((s, j) => s + (j.pluie as number), 0);
  const pluviometre7j = pluie7j.some((j) => j.pluieSource === "pluviometre");

  // Graphiques : prélèvements avec rejet (ou devenir à confirmer) seulement ; flux quantifiés en % de la VLE flux.
  // Référence avant finition (sortie du décanteur) à gauche, unité de finition à droite (demande du 10/12/2026) :
  // les deux graphiques ont les mêmes lignes, dans le même ordre, pour comparer avant / après paramètre par paramètre.
  const maxima = (lignes: typeof f.lignes): LigneMaximum[] =>
    f.colonnes.map((c) => {
      const cellules = lignes.flatMap((l) => {
        const cel = l.cellules.get(c.parametre.id);
        return cel ? [{ l, cel }] : [];
      });
      return {
        libelle: c.parametre.symbole || c.parametre.nom,
        valeurs: cellules.flatMap(({ l, cel }) =>
          cel.flux?.type === "valeur" && cel.pourcent !== null ? [{ date: l.libelle, pourcent: cel.pourcent }] : [],
        ),
        note: cellules.length > 0 ? "< LQ" : "non analysé",
      };
    });
  const uniteBrut = maxima(f.lignes.filter((l) => !l.recircule && !l.avantFinition));
  const referenceBrut = maxima(f.lignes.filter((l) => l.avantFinition));
  const traces = (l: LigneMaximum) => l.valeurs.length > 0;
  // Paramètres tracés d'un côté au moins ; d'abord ceux mesurés des deux côtés, puis les autres (ordre d'affichage conservé).
  const communs = uniteBrut.map((u, i) => traces(u) && traces(referenceBrut[i]));
  const garder = uniteBrut.map((u, i) => traces(u) || traces(referenceBrut[i]));
  const ordre = [...uniteBrut.keys()].filter((i) => garder[i]).sort((i, j) => Number(communs[j]) - Number(communs[i]) || i - j);
  const unite = ordre.map((i) => uniteBrut[i]);
  const reference = ordre.map((i) => referenceBrut[i]);
  const avecUnite = unite.some(traces);
  const avecReference = reference.some(traces);
  const yMax = 150;

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Flux" referentiel={referentiel} parametresUrl={parametresUrl} />
      <main className="tableau">
        <h1 className="titre-page">Conformité en flux</h1>
        <p className="explication">
          Flux du jour = concentration × volume du jour. Volume du jour, dans cet ordre : volume mesuré sur 24 h ; sinon écart d&apos;index du compteur de l&apos;unité entre le relevé du jour du prélèvement et le relevé précédent, ramené à 24 h (relevés espacés de plus de 24 h : tout l&apos;écart est attribué au jour du prélèvement, majorant) ; à défaut, débit de traitement lors de la mesure × 24 h. Seuls les relevés validés comptent.
          VLE en flux : valeurs de l&apos;AP du 23/01/2023 pour le rejet 2 (débit de référence 1 012,17 m³/j), sans recalcul ;
          proposition Antea vA (non validée) : concentration × débit de calcul × 24 h.
        </p>
        {peutValider && (
          <p className="filtre">
            <Link href={lienApercu} className="pastille" aria-current={apercu ? "true" : undefined}>
              {apercu ? "Masquer les données non validées" : `Aperçu : inclure les données non validées (${f.nonValides} analyse${f.nonValides > 1 ? "s" : ""}, ${relevesNonValides} relevé${relevesNonValides > 1 ? "s" : ""})`}
            </Link>
            <DebitCalcul referentiel={referentiel} />
          </p>
        )}
        {!peutValider && <p className="filtre"><DebitCalcul referentiel={referentiel} /></p>}
        {apercu && <p className="alerte">Aperçu administratrice : les analyses et relevés non validés sont inclus.</p>}

        {f.colonnes.length === 0 ? (
          <p className="alerte">
            Aucune analyse validée ne porte sur un paramètre doté d&apos;une VLE en flux.
          </p>
        ) : (
          <>
            <div className="comparaison-flux">
              {avecReference && (
                <section className="carte" aria-labelledby="g-flux-ref">
                  <h2 id="g-flux-ref">Avant finition : sortie du décanteur, en % de la {COURT[referentiel]}</h2>
                  <p className="carte-note">
                    Campagnes d&apos;autosurveillance LPL de 2026 en sortie du décanteur lamellaire, avant l&apos;unité de finition : bilans 24 h,
                    volume rejeté mesuré. Elles ne jugent pas l&apos;unité ; elles montrent le rejet avant sa mise en service.
                  </p>
                  <BarresMaximum
                    lignes={reference}
                    couleur="#5f6b66"
                    yMax={yMax}
                    reference={`100 % de la ${COURT[referentiel]}`}
                    description={`Avant finition, flux du jour en pourcentage de la ${COURT[referentiel]}, maximum par paramètre : ${reference.filter(traces).map((u) => u.libelle).join(", ")}`}
                  />
                </section>
              )}
              <section className="carte" aria-labelledby="g-flux">
                <h2 id="g-flux">Après l&apos;unité de finition : flux du jour en % de la {COURT[referentiel]}</h2>
                <p className="carte-note">
                  Mêmes paramètres, dans le même ordre, que le graphique avant finition. Au-dessus de 100 % : non conforme en flux.
                  Eaux recirculées : pas de rejet, elles ne figurent pas ici. La barre va jusqu&apos;au flux le plus élevé (valeur et date au bout),
                  chaque trait blanc est un autre prélèvement ; « &lt; LQ » : flux sous la limite de quantification, non tracé. Au-delà de 150 %, barre coupée et marquée ▶.
                </p>
                {!avecUnite ? (
                  <p className="vide">Aucun flux quantifié sur un prélèvement de l&apos;unité avec rejet.</p>
                ) : (
                  <BarresMaximum
                    lignes={unite}
                    couleur="#0B6E8C"
                    yMax={yMax}
                    reference={`100 % de la ${COURT[referentiel]}`}
                    description={`Après l'unité, flux du jour en pourcentage de la ${COURT[referentiel]}, maximum par paramètre : ${unite.filter(traces).map((u) => u.libelle).join(", ")}`}
                  />
                )}
              </section>
            </div>

            {/* Pleine largeur, comme le cadre Flux journaliers (demande du 16/12/2026). */}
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
                        <th key={c.parametre.id} scope="col" title={c.parametre.nom}>
                          {c.parametre.symbole || c.parametre.nom}
                        </th>
                      ))}
                      <th scope="col">Débit max conseillé</th>
                      <th scope="col">Rejet au milieu</th>
                    </tr>
                    {/* Ligne des VLE flux du référentiel choisi, chaque valeur sous son paramètre (demande du 16/12/2026). */}
                    <tr className="ligne-vle">
                      <th scope="row" colSpan={3}>{COURT[referentiel]}</th>
                      {f.colonnes.map((c) => (
                        <td key={c.parametre.id}>{texteGj(c.seuil.fluxMax)}</td>
                      ))}
                      <td aria-hidden="true" />
                      <td aria-hidden="true" />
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
                            {l.volume && l.volume.methode !== "mesure_24h" && (
                              <span className="unite" title={methodeVolume(l.volume, l.prelevement.debitM3h)}>
                                {l.volume.methode === "debit_x_24h" ? " (débit × 24 h)" : l.volume.compteur.majorant ? " (compteur, majorant)" : " (compteur)"}
                              </span>
                            )}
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
              <p className="note">
                Pluviomètre du site (lecture portée au jour du relevé{pluviometre7j ? ", elle peut couvrir des jours plus anciens" : ""}), sinon station Météo-France de Mérignac (33281001).
              </p>
            </section>
            <section className="carte">
              <h3>Prévisions</h3>
              <p className="chiffre">
                {previsionsDuJour && previsionsDuJour.some((p) => p !== null)
                  ? previsionsDuJour.map((p) => (p === null ? "—" : `${nombre(p)}`)).join(" · ") + " mm"
                  : "—"}
              </p>
              <p className="note">
                {meteoDuJour
                  ? `${(meteoDuJour.previsionJour ?? null) !== null ? "Jour même · " : ""}J+1 · J+2 · J+3, au ${dateLongue(meteoDuJour.date)}.`
                  : "Aucune donnée météo."}
              </p>
            </section>
          </div>
          <p className="explication">
            {periode === "route"
              ? "Depuis la mise en route, une colonne par mois : pluie et volume traité cumulés sur le mois, niveau du bassin moyenné sur les relevés du mois. "
              : "Une colonne par jour. Fond gris : recirculation constatée au passage. Barre en bleu clair : valeur couvrant plusieurs jours, portée au jour du relevé (pluie lue au pluviomètre depuis le relevé précédent, volume tiré d'un écart d'index). "}
            Sources : relevés de passage validés (pluie lue au pluviomètre du site, posé le 17/12/2026 ; volume du jour, à défaut écart d&apos;index du compteur avec le relevé précédent ; niveau du bassin) et table MÉTÉO (Mérignac pour les jours sans lecture du pluviomètre).
            Les débitmètres et le raccordement des sondes de niveau à l&apos;application (phase 2) prendront le relais.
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
                          {c.pluie === null ? (j?.pluieDans ? `compris dans la lecture du ${dateCourte(j.pluieDans)}` : "—") : `${nombre(c.pluie)} mm`}
                          {periode === "route" ? (
                            <span className="unite"> ({c.joursPluie} j)</span>
                          ) : j?.pluieSource === "merignac" ? (
                            <span className="unite"> (Mérignac)</span>
                          ) : j?.pluieSource === "pluviometre" ? (
                            <span className="unite">{j.pluieDepuis ? ` (pluviomètre, depuis le ${dateCourte(j.pluieDepuis)})` : " (pluviomètre)"}</span>
                          ) : null}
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
