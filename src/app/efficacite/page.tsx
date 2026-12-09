import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import type { Mesure } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import { FIN_MISE_EN_ROUTE, construireEfficacite, texteAbattement, type Efficacite } from "@/lib/efficacite";
import { estMetal, uniteColonne } from "@/lib/resultats";
import { dateCourte, nombre } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { CommentairesAnalyse } from "@/components/CommentairesAnalyse";
import { BarresHorizontales, HalteresEntreeSortie, ROUGE, couleurSerie, type Repere } from "@/components/GraphiquesEfficacite";

/** Référence « avant finition » (décanteur seul) : gris, comme les points « avant finition » de l'écran Résultats. */
const GRIS_REFERENCE = "#5f6b66";

const COURT = { "VLE en vigueur": "VLE en vigueur", "VLE au 01/01/2027": "VLE 2027", "Proposition Antea vA": "Antea vA (non validée)" } as const;
const STYLE_REPERE = {
  "VLE en vigueur": { couleur: ROUGE, tirets: undefined },
  "VLE au 01/01/2027": { couleur: ROUGE, tirets: "6 4" },
  "Proposition Antea vA": { couleur: "#5E3F8A", tirets: "2 4" },
} as const;

function graphiqueEntreeSortie(e: Efficacite, parametreId: string) {
  const p = e.parametres.find((x) => x.id === parametreId);
  if (!p) return null;
  const metal = estMetal(p);
  const facteur = (m: Mesure) => (metal && (m.unite === "mg/L" || m.unite === "") ? 1000 : 1);
  const val = (m: Mesure) => {
    const v = m.inferieurLQ ? m.lq : m.valeur;
    return v === null ? null : v * facteur(m);
  };
  // Référence « avant finition » (décanteur seul) en tête, puis l'unité.
  const lignes = [...e.reference.map((x) => ({ ...x, libelle: `${x.libelle} décanteur seul` })), ...e.paires]
    .filter((x) => x.mesures.has(p.id))
    .map((x) => {
      const m = x.mesures.get(p.id)!;
      return { libelle: x.libelle, entree: val(m.entree), entreeLQ: m.entree.inferieurLQ, sortie: val(m.sortie), sortieLQ: m.sortie.inferieurLQ, texte: texteAbattement(m.abattement), miseEnRoute: x.miseEnRoute };
    });
  const unite = uniteColonne(p) || p.unite;
  const echelleSeuil = metal ? 1000 : 1;
  const reperes: Repere[] = (e.seuils.get(p.id) ?? []).map((s) => ({
    valeur: s.concMax * echelleSeuil,
    libelle: `${COURT[s.referentiel]} · ${nombre(s.concMax * echelleSeuil)}`,
    ...STYLE_REPERE[s.referentiel],
  }));
  // Un seuil très au-dessus des mesures (plus de 3 fois la plus forte) écraserait le graphique : il est écrit dessous, hors échelle.
  const maxDonnees = Math.max(0, ...lignes.flatMap((l) => [l.entree ?? 0, l.sortie ?? 0]));
  // Seuils de même valeur (ex. MES 35 mg/L dans les trois référentiels) : une seule ligne, libellés réunis.
  const fusionnes: Repere[] = [];
  for (const r of reperes) {
    const meme = fusionnes.find((f) => f.valeur === r.valeur);
    if (meme) meme.libelle = `${meme.libelle.split(" · ")[0]}, ${r.libelle}`;
    else fusionnes.push({ ...r });
  }
  const dansEchelle = fusionnes.filter((r) => maxDonnees === 0 || r.valeur <= 3 * maxDonnees);
  const horsEchelle = fusionnes.filter((r) => !dansEchelle.includes(r));
  return { p, lignes, reperes: dansEchelle, horsEchelle, unite };
}

export default async function EfficacitePage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const peutValider = can(utilisateur.role, "valider_prelevement");
  const apercu = peutValider && param("apercu") === "1";

  let e: Efficacite;
  try {
    e = construireEfficacite(await lireMesures(), apercu);
  } catch (err) {
    console.error("[efficacite] lecture Airtable impossible :", err instanceof Error ? err.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Efficacité" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const lien = (changes: Record<string, string>) => {
    const q = new URLSearchParams({ ...(apercu ? { apercu: "1" } : {}), ...(param("param") ? { param: param("param") as string } : {}), ...changes });
    for (const [k, v] of [...q.entries()]) if (v === "") q.delete(k);
    return `?${q}`;
  };

  // Barres : référence « décanteur seul » (gris), puis prélèvements de l'unité après la mise en route (résine en régime établi).
  const unite = e.paires.filter((x) => !x.miseEnRoute);
  const apres = [...e.reference, ...unite];
  const series = [
    ...e.reference.map((x) => `${x.libelle} · décanteur seul`),
    ...unite.map((x) => `${x.libelle}${x.sortie.debitM3h !== null ? ` · ${nombre(x.sortie.debitM3h)} m³/h` : ""}`),
  ];
  const couleurs = [...e.reference.map(() => GRIS_REFERENCE), ...unite.map((_, i) => couleurSerie(i, unite.length))];
  // Barres : paramètres avec au moins un abattement après l'unité de finition (la comparaison porte sur
  // l'unité) ; ceux analysés seulement en référence « décanteur seul » sont lus dans le tableau de référence.
  const aBarre = (p: (typeof e.parametres)[number], liste: typeof apres) => liste.some((x) => x.mesures.get(p.id)?.abattement);
  const groupes = e.parametres
    .filter((p) => aBarre(p, unite))
    .map((p) => ({
      libelle: p.symbole || p.nom,
      barres: apres.map((x, i) => {
        const a = x.mesures.get(p.id)?.abattement ?? null;
        return { serie: series[i], pourcent: a ? a.pourcent : null, texte: texteAbattement(a) };
      }),
    }));
  const referenceSeule = e.parametres.filter((p) => !aBarre(p, unite) && aBarre(p, e.reference));
  // Tableaux : seulement les paramètres ayant au moins un abattement dans le tableau.
  const colonnesPaliers = e.parametres.filter((p) => aBarre(p, e.paliers.flatMap((pa) => pa.paires)));
  const lignesReference = e.parametres.filter((p) => aBarre(p, apres));
  const cuivre = e.parametres.find((p) => p.nom === "Cuivre") ?? e.parametres[0];
  const choisi = e.parametres.find((p) => p.id === param("param")) ?? cuivre;
  const es = choisi ? graphiqueEntreeSortie(e, choisi.id) : null;
  const [, mFin, jFin] = FIN_MISE_EN_ROUTE.split("-");

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Efficacité" />
      <main className="tableau">
        <h1 className="titre-page">Efficacité de la station</h1>
        <p className="explication">
          Abattement = (entrée − sortie) ÷ entrée, calculé sur le même prélèvement : eau brute du bassin et eau traitée
          en sortie de résine du même rapport Eurofins. Quand la sortie est inférieure à la limite de quantification,
          l&apos;abattement est calculé avec la LQ et affiché « supérieur à » (« &gt; x % »). Les prélèvements jusqu&apos;au {jFin}/{mFin} inclus
          (mise en route, résine neuve) sont repérés à part. pH, conductivité et température ne sont pas des grandeurs abattues : ils n&apos;apparaissent pas ici.
          En référence « avant finition », l&apos;abattement du décanteur lamellaire seul (campagne LPL de 2026 avec analyse de l&apos;entrée du décanteur)
          est comparé à celui du décanteur suivi de l&apos;unité de finition.
        </p>
        {peutValider && (
          <p className="filtre">
            <Link href={lien({ apercu: apercu ? "" : "1" })} className="pastille" aria-current={apercu ? "true" : undefined}>
              {apercu ? "Masquer les analyses non validées" : "Aperçu : inclure les analyses non validées"}
            </Link>
          </p>
        )}
        {apercu && <p className="alerte">Aperçu administratrice : les analyses non validées sont incluses.</p>}

        {e.paires.length === 0 && e.reference.length === 0 ? (
          <p className="vide">Aucun prélèvement validé ne dispose à la fois de l&apos;eau brute et de l&apos;eau traitée.</p>
        ) : (
          <>
            <div className="grille-courbes">
              <section className="carte" aria-labelledby="g-barres">
                <h2 id="g-barres">Abattement par paramètre (%)</h2>
                <p className="carte-note">
                  {e.reference.length > 0 && "En gris : référence avant finition, décanteur lamellaire seul (campagne LPL). En bleu : décanteur + unité de finition, après la mise en route. "}
                  Un abattement négatif (sortie plus chargée que l&apos;entrée) est tracé à 0 et écrit au bout de la ligne.
                </p>
                {groupes.length === 0 ? (
                  <p className="vide">Pas encore de prélèvement après la mise en route.</p>
                ) : (
                  <BarresHorizontales
                    groupes={groupes}
                    series={series}
                    couleurs={couleurs}
                    description={`Abattement par paramètre pour les prélèvements ${series.join(", ")}`}
                  />
                )}
                {referenceSeule.length > 0 && (
                  <p className="carte-note">
                    Analysés seulement en référence (décanteur seul), voir le tableau de référence : {referenceSeule.map((p) => p.symbole || p.nom).join(", ")}.
                  </p>
                )}
              </section>

              {es && (
                <section className="carte" aria-labelledby="g-es">
                  <h2 id="g-es">{es.p.nom} : entrée → sortie{es.unite ? ` (${es.unite})` : ""}</h2>
                  <p className="carte-note">Point creux : eau brute · point plein : eau traitée (creux pointillé si &lt; LQ, tracé à la LQ) · fond gris : mise en route.</p>
                  <nav aria-label="Paramètre affiché" className="filtre">
                    {e.parametres.map((p) => (
                      <Link key={p.id} href={lien({ param: p.id })} className="pastille" aria-current={p.id === es.p.id ? "true" : undefined}>{p.symbole || p.nom}</Link>
                    ))}
                  </nav>
                  <HalteresEntreeSortie
                    lignes={es.lignes}
                    reperes={es.reperes}
                    unite={es.unite}
                    description={`${es.p.nom} en entrée et en sortie, ${es.lignes.map((l) => `${l.libelle} ${l.texte}`).join(", ")}`}
                  />
                  {es.horsEchelle.length > 0 && (
                    <p className="carte-note">Hors échelle (très au-dessus des mesures) : {es.horsEchelle.map((r) => `${r.libelle}${es.unite ? ` ${es.unite}` : ""}`).join(" ; ")}.</p>
                  )}
                  {[...es.reperes, ...es.horsEchelle].some((r) => r.libelle.includes("Antea")) && <p className="carte-note">Antea vA : proposition non validée, affichée pour comparaison.</p>}
                </section>
              )}
            </div>

            <section aria-labelledby="t-paliers" className="bloc">
              <h2 id="t-paliers">Par palier de débit</h2>
              <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-paliers">
                <table className="conformite resultats">
                  <thead>
                    <tr>
                      <th scope="col">Palier</th>
                      <th scope="col">Prélèvements</th>
                      {colonnesPaliers.map((p) => <th key={p.id} scope="col">{p.symbole || p.nom}</th>)}
                      <th scope="col">Contexte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.paliers.map((pa, i) => (
                      <tr key={String(pa.debitM3h)}>
                        <th scope="row">{pa.debitM3h === null ? "Débit non renseigné" : `${nombre(pa.debitM3h)} m³/h`}</th>
                        <td>{pa.paires.map((x) => x.libelle).join(" · ")}</td>
                        {colonnesPaliers.map((p) => (
                          <td key={p.id}>{pa.paires.map((x) => texteAbattement(x.mesures.get(p.id)?.abattement)).join(" · ")}</td>
                        ))}
                        <td className="contexte">
                          {pa.contexte.length === 0 ? "—" : (
                            <>
                              <span>{pa.contexte[0]}</span>
                              {pa.contexte.length > 1 && (
                                <>
                                  {" "}
                                  <button type="button" className="lien-contexte" popoverTarget={`ctx-${i}`}>
                                    Détail ({pa.contexte.length})
                                  </button>
                                  <div id={`ctx-${i}`} popover="auto" className="fenetre-contexte" role="dialog" aria-label={`Contexte du palier ${pa.debitM3h === null ? "sans débit" : `${nombre(pa.debitM3h)} m³/h`}`}>
                                    <h3>Contexte · {pa.debitM3h === null ? "débit non renseigné" : `${nombre(pa.debitM3h)} m³/h`}</h3>
                                    <ul>{pa.contexte.map((c) => <li key={c}>{c}</li>)}</ul>
                                    <button type="button" className="bouton-secondaire" popoverTarget={`ctx-${i}`} popoverTargetAction="hide">Fermer</button>
                                  </div>
                                </>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="carte-note">
                Valeurs calculées automatiquement à partir des rapports Eurofins validés. Dans chaque case, un pourcentage par prélèvement, dans l&apos;ordre de la colonne « Prélèvements ».
                La colonne « Contexte » reprend les faits datés du journal d&apos;exploitation et leur source.
                {e.sansEntree.length > 0 && ` Sans eau brute appariée, donc sans abattement : ${e.sansEntree.join(", ")}.`}
              </p>
            </section>

            {(e.reference.length > 0 || e.referenceSansEntree.length > 0) && (
              <section aria-labelledby="t-reference" className="bloc">
                <h2 id="t-reference">Référence avant finition : décanteur seul comparé à décanteur + finition</h2>
                {e.reference.length === 0 ? (
                  <p className="vide">Aucune campagne en sortie du décanteur ne dispose d&apos;une analyse de l&apos;entrée du décanteur le même jour.</p>
                ) : (
                  <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-reference">
                    <table className="conformite resultats">
                      <thead>
                        <tr>
                          <th scope="col">Paramètre</th>
                          {e.reference.map((x) => <th key={x.sortie.id} scope="col" className="colonne-avant-finition">{x.libelle} · décanteur seul ({x.sortie.laboratoire || "LPL"})</th>)}
                          {unite.map((x) => <th key={x.sortie.id} scope="col">{x.libelle} · décanteur + finition{x.sortie.debitM3h !== null ? `, ${nombre(x.sortie.debitM3h)} m³/h` : ""}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {lignesReference.map((p) => (
                          <tr key={p.id}>
                            <th scope="row">{p.symbole || p.nom}</th>
                            {e.reference.map((x) => <td key={x.sortie.id} className="colonne-avant-finition">{texteAbattement(x.mesures.get(p.id)?.abattement)}</td>)}
                            {unite.map((x) => <td key={x.sortie.id}>{texteAbattement(x.mesures.get(p.id)?.abattement)}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="carte-note">
                  Abattement entre l&apos;entrée du décanteur lamellaire (point d&apos;eaux brutes de SOLREM) et, colonnes sur fond beige, la sortie du décanteur
                  (autosurveillance LPL 2026, bilan 24 h) ou, colonnes sur fond blanc, la sortie de l&apos;unité de finition (prélèvements après la mise en route).
                  Les campagnes et les prélèvements ne sont pas simultanés : la comparaison est indicative.
                  {e.referenceSansEntree.length > 0 && ` Campagnes en sortie du décanteur sans analyse de l'entrée, donc sans abattement (concentrations dans l'écran Résultats) : ${e.referenceSansEntree.join(", ")}.`}
                </p>
              </section>
            )}
          </>
        )}
        <p className="carte-note">Mise à jour : {dateCourte(maintenantParis().date)}.</p>
        <CommentairesAnalyse ecran="Efficacité" utilisateur={utilisateur} />
      </main>
    </>
  );
}
