import Link from "next/link";
import type { ReactNode } from "react";
import { alerteHcSortie } from "@/lib/vue-ensemble";
import { PARAMETRE_METAUX_TOTAUX, estSommeMetaux } from "@/lib/metaux-totaux";
import type { Alerte } from "@/lib/alertes";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { lireReleves } from "@/lib/airtable/releves";
import { referentielDepuisCle, type Referentiel } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import {
  DEVENIRS,
  PERIODES,
  SOURCES,
  construireResultats,
  echelleHaute,
  estMetal,
  libelleDevenir,
  peutChangerDevenir,
  periodeDepuis,
  reperesCellule,
  sourceDepuis,
  uniteColonne,
  valeurCellule,
  type Periode,
  type Serie,
  type Source,
} from "@/lib/resultats";
import { dateCourte, nombre } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { CommentairesAnalyse } from "@/components/CommentairesAnalyse";
import { GraphiqueSerie } from "@/components/GraphiqueSerie";
import { Fenetre } from "@/components/Fenetre";
import type { Devenir, Parametre } from "@/lib/airtable/mesures-regles";
import { changerDevenir } from "./actions";

const COURT: Record<Referentiel, string> = { "VLE en vigueur": "VLE en vigueur", "VLE au 01/01/2027": "VLE 2027", "Proposition Antea vA": "Antea vA" };

function Courbe({ s, referentiel, choix }: { s: Serie; referentiel: Referentiel; choix?: ReactNode }) {
  const metal = estMetal(s.parametre);
  const facteur = metal && s.points.some((p) => p.mesure?.unite === "mg/L") ? 1000 : 1;
  const unite = uniteColonne(s.parametre);
  const val = (v: number | null) => (v === null ? null : v * facteur);
  const somme = estSommeMetaux(s.parametre.id);
  const composants = s.parametre.id === PARAMETRE_METAUX_TOTAUX.id ? "Pb + Cu + Cr + Ni + Zn + Sn + Cd + Hg + Fe + Al" : "Mn + Fe + Co + Ni + Cu + Zn + Ag + Pb";
  const points = s.points.map((p) => ({
    libelle: p.manquants && p.manquants.length > 0 ? `${p.libelle} *` : p.libelle,
    valeur: p.mesure === null ? null : val(p.mesure.inferieurLQ ? p.mesure.lq : p.mesure.valeur),
    inferieurLQ: p.mesure?.inferieurLQ ?? false,
    recircule: p.recircule,
    avantFinition: p.avantFinition,
  }));
  const estPh = s.parametre.nom === "pH";
  const max = s.seuil?.concMax ?? null;
  // Métaux totaux : la VLE (15 mg/L) écraserait les points ; elle est alors indiquée hors échelle.
  const plusHaut = Math.max(0, ...points.map((p) => p.valeur ?? 0));
  const vleHorsEchelle = somme && max !== null && plusHaut > 0 && max * facteur > 5 * plusHaut;
  const yMax = estPh ? 14 : echelleHaute([...points.map((p) => p.valeur ?? 0), max === null || vleHorsEchelle ? 0 : max * facteur]);
  const partiels = s.points.filter((p) => p.manquants && p.manquants.length > 0);
  const titre = `${s.parametre.nom}${unite ? ` (${unite})` : ""}`;
  return (
    <section className="carte" aria-labelledby={`c-${s.parametre.id}`}>
      <h3 id={`c-${s.parametre.id}`}>{titre}</h3>
      {choix}
      {/* Une seule ligne de note par carte : les explications longues sont en fenêtre, pour que les
          graphiques d'une même ligne gardent la même hauteur. */}
      <div className="carte-note-ligne">
        <p className="carte-note">
          {estPh
            ? `${COURT[referentiel]} : ${nombre(s.seuil?.concMin ?? 5.5)} – ${nombre(max ?? 8.5)}`
            : max !== null
              ? `${COURT[referentiel]} : ${nombre(max * facteur)}${unite ? ` ${unite}` : ""}${vleHorsEchelle ? " (hors échelle)" : ""}`
              : `${COURT[referentiel]} : pas de seuil en concentration`}
        </p>
        {somme && (
          <Fenetre libelle="Détails" titre={s.parametre.nom}>
            <p>
              Somme {composants} (AP du 23/01/2023, VLE 15 mg/L), calculée par l&apos;application. Un composant &lt; LQ est compté à sa LQ :
              la somme est alors un majorant (point creux).
            </p>
            {vleHorsEchelle && <p>La VLE ({nombre((max as number) * facteur)} {unite}) est hors échelle : la somme la plus haute en représente {nombre((plusHaut / (max as number)) * 100)} %.</p>}
            {partiels.length > 0 && (
              <>
                <p>* Somme partielle ({partiels.length} prélèvement(s)) : composants non analysés ce jour-là, non comptés.</p>
                <ul className="historique">{partiels.map((p) => <li key={p.libelle}>{p.libelle} : {p.manquants?.join(", ")}</li>)}</ul>
              </>
            )}
          </Fenetre>
        )}
      </div>
      <GraphiqueSerie
        titre={titre}
        unite={unite || "unité pH"}
        points={points}
        yMax={yMax}
        bande={estPh ? { min: s.seuil?.concMin ?? 5.5, max: max ?? 8.5 } : undefined}
        lignes={!estPh && max !== null && !vleHorsEchelle ? [{ valeur: max * facteur, libelle: `${COURT[referentiel]} · ${nombre(max * facteur)}`, tirets: true }] : []}
      />
    </section>
  );
}

/** Tableau des eaux traitées : sur l'écran, les paramètres tracés ; en fenêtre, tous les paramètres de l'arrêté. */
function TableauEauxTraitees({ r, colonnes, titreId, editable }: {
  r: ReturnType<typeof construireResultats>;
  colonnes: Parametre[];
  titreId: string;
  editable: (devenir: Devenir) => boolean;
}) {
  return (
    <div className="defilement" tabIndex={0} role="region" aria-labelledby={titreId}>
      <table className="conformite resultats">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Rejet au milieu</th>
            <th scope="col">Débit</th>
            <th scope="col">Rapport</th>
            {colonnes.map((p) => (
              <th key={p.id} scope="col" className={r.nonAnalyses.has(p.id) ? "non-analyse" : undefined}>
                {estSommeMetaux(p.id) ? (p.id === PARAMETRE_METAUX_TOTAUX.id ? "Métaux totaux" : "Métaux totaux (2ᵉ somme)") : p.symbole || p.nom}
                {uniteColonne(p) && !estMetal(p) ? <span className="unite"> {uniteColonne(p)}</span> : null}
                {r.nonAnalyses.has(p.id) && <span className="unite"> non analysé</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.lignes.map((l) => (
            <tr key={l.prelevement.id} className={l.avantFinition ? "ligne-avant-finition" : undefined}>
              <th scope="row">{l.libelle}{!l.prelevement.valide && <span className="reserve"> non validé</span>}</th>
              <td>
                {l.avantFinition ? (
                  "Oui · sortie décanteur, avant finition"
                ) : editable(l.prelevement.devenir) ? (
                  <form action={changerDevenir} className="form-ligne">
                    <input type="hidden" name="id" value={l.prelevement.id} />
                    <label className="sr" htmlFor={`d-${l.prelevement.id}`}>Rejet au milieu le {l.libelle}</label>
                    <select id={`d-${l.prelevement.id}`} name="devenir" defaultValue={l.prelevement.devenir || "Rejeté au milieu"}>
                      {DEVENIRS.map((d) => <option key={d} value={d}>{libelleDevenir(d)}</option>)}
                    </select>
                    <button type="submit" className="bouton-secondaire">OK</button>
                  </form>
                ) : (
                  libelleDevenir(l.prelevement.devenir)
                )}
              </td>
              <td>{l.prelevement.debitM3h === null ? "—" : `${nombre(l.prelevement.debitM3h)} m³/h`}</td>
              <td>{l.prelevement.numeroRapport || "—"}</td>
              {colonnes.map((p) => {
                const c = l.cellules.get(p.id);
                if (!c) return <td key={p.id}>—</td>;
                const reperes = reperesCellule(c);
                // Dépassement : la valeur elle-même en rouge gras suffit (décision du 09/12/2026), pas de carré.
                const depasse = c.etat === "non_conforme";
                return (
                  <td key={p.id} className={depasse ? "depasse-vle" : undefined}>
                    {valeurCellule(c.mesure, estMetal(p), nombre)}
                    {c.manquants && c.manquants.length > 0 && <abbr title={`Somme partielle : ${c.manquants.join(", ")} non analysé(s)`}> *</abbr>}
                    {depasse && <span className="sr"> (au-dessus du seuil)</span>}
                    {reperes && <span className="reperes"> {reperes}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ResultatsPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const aujourdhui = maintenantParis().date;
  const referentiel = referentielDepuisCle(param("ref"), aujourdhui);
  const periode = periodeDepuis(param("periode"));
  const source = sourceDepuis(param("source"));
  const peutValider = can(utilisateur.role, "valider_prelevement");
  const apercu = peutValider && param("apercu") === "1";
  const peutSaisir = can(utilisateur.role, "saisir_passage");
  const peutCorriger = can(utilisateur.role, "corriger_saisie");
  const peutExporter = can(utilisateur.role, "exporter");

  let r;
  let alerteHc: Alerte | null = null;
  try {
    const [mesures, releves] = await Promise.all([lireMesures(), lireReleves()]);
    r = construireResultats(mesures, releves, referentiel, apercu, periode, aujourdhui, param("autre") ?? null);
    alerteHc = alerteHcSortie(mesures, referentiel, apercu);
  } catch (e) {
    console.error("[resultats] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Résultats" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  // Paramètres d'URL conservés d'un filtre à l'autre (référentiel, période, source, aperçu).
  const courant: Record<string, string> = {
    ...(param("ref") ? { ref: param("ref") as string } : {}),
    ...(periode !== "tout" ? { periode } : {}),
    ...(source !== "tout" ? { source } : {}),
    ...(apercu ? { apercu: "1" } : {}),
    ...(param("autre") ? { autre: param("autre") as string } : {}),
  };
  const lien = (changes: Record<string, string>) => {
    const q = new URLSearchParams({ ...courant, ...changes });
    for (const [k, v] of [...q.entries()]) if (v === "tout" || v === "") q.delete(k);
    return `?${q}`;
  };
  const urlEntete: Record<string, string> = Object.fromEntries(Object.entries(courant).filter(([k]) => k !== "ref"));
  const montrerLabo = source !== "insitu";
  const montrerInSitu = source !== "labo";
  const doublons = new Set(r.lignes.filter((l) => l.libelle.includes("n°")).map((l) => dateCourte(l.prelevement.date)));

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Résultats" referentiel={referentiel} parametresUrl={urlEntete} />
      <main className="tableau">
        <h1 className="titre-page">Résultats analytiques au point de rejet</h1>
        {alerteHc && (
              <p role="alert" className="alerte"><strong>{alerteHc.titre}.</strong> {alerteHc.detail}</p>
        )}

        <div className="filtres">
          <nav aria-label="Période" className="filtre">
            <span>Période</span>
            {(Object.keys(PERIODES) as Periode[]).map((p) => (
              <Link key={p} href={lien({ periode: p })} className="pastille" aria-current={p === periode ? "true" : undefined}>{PERIODES[p]}</Link>
            ))}
          </nav>
          <nav aria-label="Source" className="filtre">
            <span>Source</span>
            {(Object.keys(SOURCES) as Source[]).map((s) => (
              <Link key={s} href={lien({ source: s })} className="pastille" aria-current={s === source ? "true" : undefined}>{SOURCES[s]}</Link>
            ))}
          </nav>
          {peutValider && (
            <p className="filtre">
              <Link href={lien({ apercu: apercu ? "" : "1" })} className="pastille" aria-current={apercu ? "true" : undefined}>
                {apercu ? "Masquer les analyses non validées" : `Aperçu : inclure les analyses non validées (${r.nonValides + r.relevesNonValides})`}
              </Link>
            </p>
          )}
        </div>

        {referentiel === "Proposition Antea vA" && (
          <p className="alerte">Proposition Antea vA : référentiel non validé, affiché à titre de comparaison seulement.</p>
        )}
        {apercu && <p className="alerte">Aperçu administratrice : les analyses et relevés non validés sont inclus.</p>}

        {montrerLabo && (
          <>
            <p className="explication">
              Chaque point est une analyse à la date du prélèvement, au point de rejet : eaux traitées par l&apos;unité de finition et,
              en référence « avant finition », campagnes d&apos;autosurveillance LPL de 2026 en sortie du décanteur lamellaire (bilans 24 h,
              analyses complètes de l&apos;arrêté), tracées à gauche en carrés gris et séparées des eaux traitées par l&apos;unité (ronds verts).
              Dates au format jour/mois (2026).
              {doublons.size > 0 && ` Plusieurs prélèvements le même jour sont numérotés (n° 1, n° 2) : ${[...doublons].join(", ")}.`}{" "}
              Point plein : valeur mesurée ; point creux : inférieur à la limite de quantification (tracé à la LQ). Zone grise : eaux recirculées, pas de rejet au milieu.
            </p>

            {r.lignes.length === 0 ? (
              <p className="vide">
                Aucune analyse validée sur cette période.
                {!apercu && r.nonValides > 0 && ` ${r.nonValides} analyse(s) en attente de validation par l'administratrice.`}
              </p>
            ) : (
              <>
                <div className="grille-courbes">
                  {r.series.filter((s) => s.parametre.id !== r.autre?.id).map((s) => <Courbe key={s.parametre.id} s={s} referentiel={referentiel} />)}
                  {(() => {
                    const choix = r.autres.length > 0 ? (
                      <form method="get" className="choix-autre-ligne" aria-label="Choisir le paramètre représenté">
                        {Object.entries(courant).filter(([k]) => k !== "autre").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                        <label htmlFor="autre">Paramètre</label>
                        <select id="autre" name="autre" defaultValue={r.autre?.id ?? ""}>
                          <option value="">— choisir —</option>
                          {r.autres.map((a) => <option key={a.parametre.id} value={a.parametre.id}>{a.parametre.nom}{a.mesure ? "" : " (non mesuré sur la période)"}</option>)}
                        </select>
                        <button type="submit" className="bouton-secondaire">Afficher</button>
                      </form>
                    ) : null;
                    const serieAutre = r.series.find((s) => s.parametre.id === r.autre?.id);
                    if (serieAutre) return <Courbe key="autre" s={serieAutre} referentiel={referentiel} choix={choix} />;
                    if (!choix) return null;
                    return (
                      <section className="carte" aria-labelledby="t-autre">
                        <h3 id="t-autre">Autre paramètre suivi (arrêté)</h3>
                        {choix}
                        <p className="carte-note">
                          {r.autre ? `${r.autre.nom} : aucune analyse sur la période.` : "Choisissez un paramètre de l'arrêté pour afficher sa courbe."}
                        </p>
                      </section>
                    );
                  })()}
                </div>

                <section aria-labelledby="t-tous" className="bloc">
                  <div className="bloc-titre">
                    <h2 id="t-tous">Eaux traitées – valeurs représentées</h2>
                    <div className="bloc-actions">
                      <Fenetre libelle="Toutes les analyses" titre="Toutes les analyses – eaux traitées" large>
                        <TableauEauxTraitees r={r} colonnes={r.colonnes} titreId="t-tous" editable={() => false} />
                        <p className="explication">
                          Tous les paramètres de l&apos;arrêté préfectoral du 23/01/2023 pour le rejet 2, analysés ou non (« non analysé » : aucune analyse sur la période),
                          puis ceux mesurés hors arrêté. Métaux en µg/L ; métaux totaux en mg/L, calculés par l&apos;application (* : somme partielle, composants
                          non analysés ce jour-là). Rouge gras : au-dessus du seuil « {referentiel} ». Faire défiler horizontalement pour voir toutes les colonnes.
                        </p>
                      </Fenetre>
                      {peutExporter && <a className="bouton-secondaire" href={`/resultats/export${lien({})}`}>Exporter (Excel)</a>}
                    </div>
                  </div>
                  <TableauEauxTraitees r={r} colonnes={r.colonnesTracees} titreId="t-tous" editable={(d) => peutChangerDevenir(d, peutSaisir, peutCorriger)} />
                  <p className="explication">
                    Métaux en µg/L. <span className="depasse-vle">Valeur en rouge gras</span> : au-dessus du seuil « {referentiel} », pour une eau rejetée au milieu ou dont le devenir est à confirmer. Eaux recirculées : pas de rejet, donc pas de conformité jugée ; ces analyses servent à vérifier l&apos;efficacité du traitement.
                    « &lt; » : inférieur à la limite de quantification (valeur = LQ, jamais 0). ▲ : accréditation retirée par le laboratoire.
                    # : délai de mise en analyse dépassé. ⚠ : limite de quantification supérieure au seuil, résultat non interprétable.
                    « Rejet au milieu » : renseigné par SOLREM, corrigeable par l&apos;administratrice ; il conditionne le calcul du flux rejeté (eaux recirculées : pas de flux).
                  </p>
                </section>
              </>
            )}
          </>
        )}

        {montrerInSitu && (
          <section aria-labelledby="t-insitu" className="bloc">
            <h2 id="t-insitu">Mesures in situ (relevés SOLREM)</h2>
            {r.releves.length === 0 ? (
              <p className="vide">
                Aucun relevé sur cette période.
                {!apercu && r.relevesNonValides > 0 && ` ${r.relevesNonValides} relevé(s) saisi(s) directement dans Airtable en attente de validation par l'administratrice.`}
              </p>
            ) : (
              <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-insitu">
                <table className="conformite resultats">
                  <thead>
                    <tr>
                      <th scope="col">Date</th><th scope="col">État du rejet</th><th scope="col">Débit</th>
                      <th scope="col">pH entrée</th><th scope="col">pH sortie</th>
                      <th scope="col">T° entrée <span className="unite">°C</span></th><th scope="col">T° sortie <span className="unite">°C</span></th>
                      <th scope="col">Cond. entrée <span className="unite">µS/cm</span></th><th scope="col">Cond. sortie <span className="unite">µS/cm</span></th>
                      <th scope="col">Turb. entrée <span className="unite">NTU</span></th><th scope="col">Turb. sortie <span className="unite">NTU</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.releves.map((v) => {
                      // Sans rejet au milieu, pas de signalement : la mesure sert au pilotage, pas à la conformité.
                      const phHors = v.etat !== "Recirculation" && v.etat !== "Pas de rejet" && v.phSortie !== null && (v.phSortie < 5.5 || v.phSortie > 8.5);
                      const n = (x: number | null) => (x === null ? "—" : nombre(x));
                      return (
                        <tr key={v.id}>
                          <th scope="row">{dateCourte(v.date)}{v.heure ? ` ${v.heure}` : ""}{!v.retenu && <span className="reserve"> non validé</span>}</th>
                          <td>{v.etat || "—"}</td>
                          <td>{v.debit === null ? "—" : `${nombre(v.debit)} m³/h`}</td>
                          <td>{n(v.phEntree)}</td>
                          <td className={phHors ? "depasse" : undefined}>{n(v.phSortie)}{phHors && <span className="sr"> (hors plage 5,5 – 8,5)</span>}</td>
                          <td>{n(v.tempEntree)}</td><td>{n(v.tempSortie)}</td>
                          <td>{n(v.condEntree)}</td><td>{n(v.condSortie)}</td>
                          <td>{n(v.turbEntree)}</td><td>{n(v.turbSortie)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="explication">
              Mesures de terrain, indicatives : elles ne remplacent pas les analyses du laboratoire. pH sortie hors 5,5 – 8,5 signalé en orange gras quand le rejet n&apos;est ni en recirculation ni fermé (mesure de terrain, pas un constat de non-conformité).
            </p>
          </section>
        )}
        <CommentairesAnalyse ecran="Résultats" utilisateur={utilisateur} />
      </main>
    </>
  );
}
