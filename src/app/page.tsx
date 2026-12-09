import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { alerteHcSortie, construireVueEnsemble, type Ligne } from "@/lib/vue-ensemble";
import type { Alerte } from "@/lib/alertes";
import { referentielDepuisCle, type Referentiel } from "@/lib/conformite/regles";
import { concentration, dateCourte, dateLongue, flux, nombre, pourcent } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { CommentairesAnalyse } from "@/components/CommentairesAnalyse";
import { Legende, Voyant } from "@/components/Voyant";
import { GraphiqueSerie } from "@/components/GraphiqueSerie";
import { lirePassages } from "@/lib/airtable/passages";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { maintenantParis, prochainPassage, statutAffiche, type Passage } from "@/lib/passages-regles";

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

export default async function VueEnsemblePage({
  searchParams,
}: {
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  // Droits revérifiés côté serveur (jamais seulement masqués dans l'interface).
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const referentiel: Referentiel = referentielDepuisCle(typeof sp.ref === "string" ? sp.ref : undefined, aujourdhui);
  // Aperçu des analyses non validées : réservé à qui peut valider (PASSATION § 5 bis).
  const peutValider = can(utilisateur.role, "valider_prelevement");
  const apercu = peutValider && sp.apercu === "1";

  let vue, passages: Passage[], noms: Map<string, string>;
  let alerteHc: Alerte | null = null;
  try {
    const [mesures, ps, us] = await Promise.all([lireMesures(), lirePassages(), listerUtilisateurs()]);
    vue = construireVueEnsemble(mesures, referentiel, apercu);
    alerteHc = alerteHcSortie(mesures, referentiel, apercu);
    passages = ps;
    noms = new Map(us.map((u) => [u.id, u.nom]));
  } catch (e) {
    console.error("[vue-ensemble] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Vue d'ensemble" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const { analyse, volume, lignes } = vue;
  const maintenant = maintenantParis();
  const prochain = prochainPassage(passages, maintenant);
  const nomsDe = (p: Passage) => p.intervenantIds.map((id) => noms.get(id) ?? "Compte retiré").join(", ") || "—";
  // Passages autour d'aujourd'hui : les trois derniers et les trois suivants.
  const tries = [...passages].sort((a, b) => a.date.localeCompare(b.date));
  const recents = [...tries.filter((p) => p.date < maintenant.date).slice(-3), ...tries.filter((p) => p.date >= maintenant.date).slice(0, 3)];
  const parametresUrl: Record<string, string> = apercu ? { apercu: "1" } : {};
  const ref = typeof sp.ref === "string" ? sp.ref : undefined;
  const lienApercu = (actif: boolean) => `?${new URLSearchParams({ ...(ref ? { ref } : {}), ...(actif ? { apercu: "1" } : {}) })}`;
  const sourceSeuils = lignes.find((l) => l.seuil?.source.startsWith("AP"))?.seuil?.source;
  const cuivreMax = Math.max(0, ...vue.seriesCuivre.map((p) => (p.mesure.inferieurLQ ? p.mesure.lq ?? 0 : p.mesure.valeur ?? 0)));
  const phMax = Math.max(0, ...vue.seriesPh.map((p) => p.mesure.valeur ?? 0));
  const cuivreYMax = Math.max(80, Math.ceil((cuivreMax * 1000 * 1.15) / 20) * 20);
  const enMicro = (mgL: number | null) => (mgL === null ? null : mgL * 1000);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Vue d'ensemble" referentiel={referentiel} parametresUrl={parametresUrl} />
      <main className="tableau">
        {referentiel === "Proposition Antea vA" && (
          <p className="alerte" role="note">
            <strong>Proposition Antea vA : non validée.</strong> Ces valeurs sont une proposition de révision, sans portée réglementaire.
            Elles ne comportent pas de VLE en flux.
          </p>
        )}

        {apercu && (
          <p className="alerte" role="note">
            <strong>Aperçu, analyses non validées comprises.</strong> Ce mode n&apos;est visible que des comptes qui valident les prélèvements.
            Les autres utilisateurs ne voient que les analyses cochées « Validé CDL ». <Link href={lienApercu(false)}>Revenir aux seules analyses validées</Link>
          </p>
        )}

        {!analyse ? (
          <section className="carte" aria-labelledby="t-vide">
            <h1 id="t-vide">Aucune analyse validée</h1>
            <p>
              Les résultats n&apos;entrent dans le tableau de bord qu&apos;après validation par CDL Expertises (case « Validé CDL »).
              {vue.nonValides > 0 && ` ${vue.nonValides} prélèvement(s) du rejet 2 attendent cette validation.`}
            </p>
            {peutValider && vue.nonValides > 0 && <p><Link href={lienApercu(true)} className="bouton">Voir l&apos;aperçu avec les analyses non validées</Link></p>}
          </section>
        ) : (
          <>
            <h1 className="sr">Vue d&apos;ensemble</h1>
            {alerteHc && (
              <p role="alert" className="alerte"><strong>{alerteHc.titre}.</strong> {alerteHc.detail} Règle d&apos;alerte proposée (hausse d&apos;au moins × 1,5 ou 50 % de la VLE), à valider.</p>
            )}
            {peutValider && !apercu && vue.nonValides > 0 && (
              <p className="info">{vue.nonValides} prélèvement(s) du rejet 2 en attente de validation. <Link href={lienApercu(true)}>Aperçu avec les analyses non validées</Link></p>
            )}

            <div className="cartes">
              <section className="carte">
                <h2>État du rejet</h2>
                <p className="chiffre">{analyse.devenir === "Recirculé vers le bassin" ? "Recirculation" : analyse.devenir === "Rejeté au milieu" ? "Ouvert" : "À confirmer"}</p>
                <p className="note">Selon la dernière analyse ({dateLongue(analyse.date)}). Saisi à chaque passage, puis automatique (vannes) en phase 2.</p>
              </section>
              <section className="carte">
                <h2>Dernière analyse laboratoire</h2>
                <p className="chiffre">{dateLongue(analyse.date)}{analyse.debitM3h !== null && ` · ${nombre(analyse.debitM3h)} m³/h`}</p>
                <p className="note">{[analyse.laboratoire, analyse.numeroRapport && `n° ${analyse.numeroRapport}`, analyse.type && `prélèvement ${analyse.type.toLowerCase()}`].filter(Boolean).join(" · ")}</p>
                {!analyse.valide && <p className="note"><strong>Non validée par CDL.</strong></p>}
              </section>
              <section className="carte">
                <h2>Débit maximal conseillé</h2>
                <p className="chiffre">{vue.debitMax ? `${nombre(vue.debitMax.m3h)} m³/h` : "—"}</p>
                <p className="note">
                  {vue.debitMax
                    ? `Limité par : ${vue.debitMax.parametre.toLowerCase()} (VLE flux ÷ concentration ÷ 24 h). Proposition : l'app ne commande pas les pompes.`
                    : vue.recircule ? "Eaux recirculées : pas de flux rejeté." : "Aucun paramètre avec VLE en flux quantifié."}
                </p>
              </section>
              <section className="carte">
                <h2>Prochain passage SOLREM</h2>
                {prochain ? (
                  <>
                    <p className="chiffre">{dateLongue(prochain.date)}{prochain.creneau && ` · ${prochain.creneau.toLowerCase()}`}</p>
                    <p className="note">{nomsDe(prochain)}{prochain.motif && ` · ${prochain.motif}`}</p>
                  </>
                ) : (
                  <>
                    <p className="chiffre">Aucun prévu</p>
                    <p className="note"><Link href="/passages">Planning des passages</Link></p>
                  </>
                )}
              </section>
            </div>

            <section className="carte" aria-labelledby="t-conf">
              <h2 id="t-conf">Conformité de la dernière analyse – eaux traitées</h2>
              <Legende />
              <div className="regle">
                <p>
                  <strong>Double contrôle.</strong> En concentration : résultat face à la VLE. En flux : résultat × volume du jour,
                  {volume?.methode === "debit_x_24h" && analyse.debitM3h !== null
                    ? ` soit ${nombre(analyse.debitM3h)} m³/h × 24 h = ${nombre(volume.m3)} m³/j le ${dateCourte(analyse.date)} (débit de traitement lors de la mesure, faute de débitmètre),`
                    : volume ? ` soit ${nombre(volume.m3)} m³ mesurés sur 24 h,` : " volume non renseigné,"}
                  {" "}face à la VLE en flux de l&apos;AP du 23/01/2023 (art. 4.3.9.1, rejet 2, débit de référence 1 012,17 m³/j).
                  Les VLE en concentration et en flux s&apos;appliquent toutes les deux, quelle que soit la méthode d&apos;échantillonnage (art. 4.3.9.1 et 9.2.4).
                </p>
                {vue.recircule && <p><strong>Eaux recirculées vers le bassin :</strong> pas de rejet au milieu, donc pas de flux rejeté.</p>}
                {analyse.devenir !== "Recirculé vers le bassin" && analyse.devenir !== "Rejeté au milieu" && (
                  <p><strong>Devenir des eaux traitées à confirmer par SOLREM</strong> : le flux est calculé comme si elles avaient été rejetées.</p>
                )}
              </div>
              <div className="defilement" tabIndex={0} role="region" aria-label="Tableau de conformité, défilable horizontalement">
                <table className="conformite">
                  <caption className="sr">Résultats du {dateLongue(analyse.date)} comparés au référentiel {referentiel}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Paramètre</th>
                      <th scope="col">Résultat {dateCourte(analyse.date)}</th>
                      <th scope="col">VLE conc.</th>
                      <th scope="col">Conc.</th>
                      <th scope="col">Flux du jour{volume ? ` (${nombre(volume.m3)} m³/j)` : ""}</th>
                      <th scope="col">VLE flux</th>
                      <th scope="col">Flux</th>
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
                        <td>{texteFlux(l)}</td>
                        <td>{l.seuil?.fluxMax != null ? flux(l.seuil.fluxMax) : "—"}</td>
                        <td><Voyant etat={l.etatFlux} /></td>
                      </tr>
                    ))}
                    {vue.nonAnalyses.length > 0 && (
                      <tr>
                        <th scope="row">{vue.nonAnalyses.join(" · ")}</th>
                        <td colSpan={6} className="note">Non analysés sur ce prélèvement</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="note">
                Seuils : {referentiel === "Proposition Antea vA" ? "proposition Antea vA, non validée." : `${sourceSeuils ?? referentiel}.`}
                {" "}pH : plage 5,5 – 8,5, règle générale ICPE (AM du 02/02/1998), retenue le 08/12/2026.
                Quand les compteurs et le débitmètre seront en place, le flux sera calculé sur le volume réellement rejeté dans la journée.
              </p>
              {analyse.observations && (
                <div className="observations">
                  <h3>Observations saisies avec le prélèvement</h3>
                  <p>{analyse.observations}</p>
                </div>
              )}
            </section>

            <div className="deux-colonnes">
              <section className="carte" aria-labelledby="t-cu">
                <h2 id="t-cu">Cuivre en sortie de station (µg/L)</h2>
                <GraphiqueSerie
                  titre="Cuivre en sortie de station"
                  unite="µg/L"
                  yMax={cuivreYMax}
                  points={vue.seriesCuivre.map((p) => ({
                    libelle: p.libelle,
                    sousLibelle: p.debitM3h !== null ? `${nombre(p.debitM3h)} m³/h` : undefined,
                    valeur: enMicro(p.mesure.inferieurLQ ? p.mesure.lq : p.mesure.valeur),
                    inferieurLQ: p.mesure.inferieurLQ,
                    recircule: p.recircule,
                  }))}
                  lignes={vue.seuilsCuivre.map((s) => ({
                    valeur: s.concMax * 1000,
                    libelle: `${s.referentiel === "Proposition Antea vA" ? "Antea (non validée)" : s.referentiel === "VLE au 01/01/2027" ? "VLE 2027" : "VLE en vigueur"} · ${nombre(s.concMax * 1000)}`,
                    tirets: s.referentiel === "Proposition Antea vA",
                  }))}
                />
                <p className="note">
                  Les trois références sont tracées quand elles entrent dans l&apos;échelle
                  {vue.seuilsCuivre.filter((s) => s.concMax * 1000 > cuivreYMax).map((s) => ` ; ${s.referentiel} : ${nombre(s.concMax * 1000)} µg/L, hors échelle`).join("")}.
                  Fond gris : eaux recirculées, pas de rejet au milieu. Marqueur creux : valeur inférieure à la LQ, tracée à la LQ.
                </p>
              </section>
              <section className="carte" aria-labelledby="t-ph">
                <h2 id="t-ph">pH en sortie</h2>
                <GraphiqueSerie
                  titre="pH en sortie de station"
                  unite="unité pH"
                  yMax={Math.max(10, Math.ceil(phMax + 0.5))}
                  bande={{ min: 5.5, max: 8.5 }}
                  points={vue.seriesPh.map((p) => ({ libelle: p.libelle, valeur: p.mesure.valeur, inferieurLQ: false, recircule: p.recircule }))}
                />
                <p className="note">Bande verte : plage 5,5 – 8,5. Mesures Eurofins de pH souvent émises avec réserves (délai d&apos;analyse) : une mesure sur site est demandée à SOLREM.</p>
              </section>
            </div>

            <div className="deux-colonnes">
              <section className="carte" aria-labelledby="t-abat">
                <h2 id="t-abat">Abattement de la station</h2>
                {vue.abattements.length === 0 ? (
                  <p className="vide">Pas d&apos;analyse des eaux brutes du même jour pour calculer l&apos;abattement.</p>
                ) : (
                  <>
                    <p className="note">Rendement entrée → sortie le {dateLongue(analyse.date)}, (entrée − sortie) ÷ entrée.</p>
                    <ul className="liste-chiffres">
                      {vue.abattements.map((a) => (
                        <li key={a.parametre}>
                          <span>{a.parametre}</span>
                          <strong>{a.valeur.minorant ? "> " : ""}{pourcent(a.valeur.pourcent)}</strong>
                        </li>
                      ))}
                    </ul>
                    <p className="note">« &gt; x % » : sortie inférieure à la LQ, rendement calculé avec la LQ.</p>
                  </>
                )}
              </section>
              <section className="carte" aria-labelledby="t-journal">
                <h2 id="t-journal">Journal d&apos;exploitation</h2>
                {vue.journal.length === 0 ? (
                  <p className="vide">Aucun événement.</p>
                ) : (
                  <ul className="journal">
                    {vue.journal.map((e) => (
                      <li key={e.id}>
                        <span className="journal-date">{dateCourte(e.date)}</span>
                        <span>
                          <strong>{e.titre}</strong>
                          {e.type && <span className="note"> · {e.type}</span>}
                          {e.statut === "Ouvert" && <span className="etiquette">Ouvert</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}

        <section className="carte" aria-labelledby="t-passages">
          <h2 id="t-passages">Passages</h2>
          {recents.length === 0 ? (
            <p className="vide">Aucun passage enregistré.</p>
          ) : (
            <div className="defilement" tabIndex={0} role="region" aria-label="Passages récents et à venir">
              <table className="conformite">
                <thead><tr><th scope="col">Date</th><th scope="col">Créneau</th><th scope="col">Intervenant</th><th scope="col">Motif</th><th scope="col">Statut</th></tr></thead>
                <tbody>
                  {recents.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{dateCourte(p.date)}</th>
                      <td>{p.creneau || "—"}</td>
                      <td>{nomsDe(p)}</td>
                      <td>{p.motif || "—"}</td>
                      <td>{statutAffiche(p, maintenant)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="note">Un passage prévu sans saisie à 18 h s&apos;affiche « Non réalisé ». <Link href="/passages">Voir le planning</Link></p>
        </section>
        <CommentairesAnalyse ecran="Vue d'ensemble" utilisateur={utilisateur} />
      </main>
    </>
  );
}
