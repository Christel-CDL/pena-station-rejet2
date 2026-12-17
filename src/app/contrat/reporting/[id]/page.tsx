import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { accesContrat } from "@/lib/auth/roles";
import { lireContrat } from "@/lib/airtable/contrat";
import { lireReportings } from "@/lib/airtable/reporting";
import { LIBELLES_STATUT_CONTROLE, type Controle, type ContenuReporting } from "@/lib/reporting";
import { dateCourte, dateLongue, nombre } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { TITRE_APP } from "@/lib/app";
import { Imprimer } from "@/app/bilan/Imprimer";

// Reporting SOLREM intersituation (décision du 17/12/2026, docs/reporting-solrem.md) : page imprimable,
// à joindre à la situation du mois (PDF produit par le navigateur). Visible des comptes qui voient le contrat.
// Le contenu est l'instantané figé à la génération : il ne change pas si les données sont corrigées ensuite.

const euros = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n));
const pc = (x: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(x * 100)} %`;
const nf = (x: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(x);
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const periodeJalon = (t: string) => (t ? t.split(" → ").map(dateLongue).join(" → ") : "—");
const CLASSE_STATUT: Record<Controle["statut"], string> = { conforme: "controle-ok", ecart: "controle-ecart", a_verifier: "controle-verifier", info: "controle-info" };

function Contenu({ c }: { c: ContenuReporting }) {
  const total = c.situation.lignes.reduce((s, l) => s + (l.montantHT ?? 0), 0);
  return (
    <>
      <section className="carte" aria-labelledby="t-situation">
        <h2 id="t-situation">Situation déclarée par SOLREM</h2>
        {c.situation.lignes.length === 0 ? (
          <p>Détail par poste non saisi au dépôt. Montant HT déclaré : {euros(c.situation.montantHT)}.</p>
        ) : (
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Lignes de la situation</caption>
              <thead><tr><th scope="col">Poste</th><th scope="col">Libellé</th><th scope="col">Facturé sur la situation</th><th scope="col">Montant HT</th></tr></thead>
              <tbody>
                {c.situation.lignes.map((l) => (
                  <tr key={l.poste}>
                    <th scope="row">{l.poste}</th>
                    <td>{l.libelle}</td>
                    <td>{l.avancement !== null ? `${pc(l.avancement)} du forfait` : l.quantite !== null ? `${nf(l.quantite)} ${l.unite}` : "—"}</td>
                    <td>{euros(l.montantHT)}</td>
                  </tr>
                ))}
                <tr><th scope="row" colSpan={3}>Total des lignes (montant HT déclaré : {euros(c.situation.montantHT)})</th><td><strong>{euros(total)}</strong></td></tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="carte" aria-labelledby="t-presence">
        <h2 id="t-presence">Présence de SOLREM sur site et passages</h2>
        <dl className="fiche">
          <dt>Jours de présence sur la période</dt>
          <dd>
            {c.presence.jours.length === 0 ? "Aucun jour de présence enregistré." : `${c.presence.jours.length} : ${c.presence.jours.map(dateCourte).join(", ")}`}
          </dd>
          <dt>Répartition par phase</dt>
          <dd>
            Phase 1 (poste 2.1) : {c.presence.periode.phase1} · Phase 2 (poste 2.2) : {c.presence.periode.phase2}
            {c.debutPhase2 ? ` (phase 2 à partir du ${dateLongue(c.debutPhase2)}, début réel au planning)` : " (phase 2 non commencée au planning)"}
          </dd>
          <dt>Cumul depuis le début</dt>
          <dd>Phase 1 : {pluriel(c.presence.cumul.phase1, "journée")} · Phase 2 : {pluriel(c.presence.cumul.phase2, "journée")} (12 journées minimum par phase, offre financière VF)</dd>
          <dt>Sources</dt>
          <dd>Journal d&apos;exploitation (case « Présence SOLREM ») : {c.presence.sources.journal} jour(s) · passages réalisés : {c.presence.sources.passages} · relevés SOLREM : {c.presence.sources.releves}</dd>
          <dt>Passages planifiés de la période</dt>
          <dd>
            {c.passages.realises} réalisé(s), {c.passages.nonRealises} non réalisé(s), {c.passages.annules} annulé(s), {c.passages.prevus} encore « prévu(s) »
            {c.passages.parMotif.length > 0 && ` · réalisés : ${c.passages.parMotif.map(([m, n]) => `${m} (${n})`).join(", ")}`}
          </dd>
        </dl>
      </section>

      <section className="carte" aria-labelledby="t-analyses">
        <h2 id="t-analyses">Analyses du suivi SOLREM</h2>
        <dl className="fiche">
          <dt>Échantillons de la période</dt>
          <dd>{c.analyses.echantillons}{c.analyses.dates.length > 0 ? ` (${c.analyses.dates.map(dateCourte).join(", ")})` : ""}{c.analyses.nonValides > 0 ? ` · dont ${c.analyses.nonValides} à valider` : ""}</dd>
          <dt>Par point</dt>
          <dd>{c.analyses.parPoint.length > 0 ? c.analyses.parPoint.map(([p, n]) => `${p} : ${n}`).join(" · ") : "—"}</dd>
        </dl>
        {c.analyses.parPoste.length > 0 && (
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Échantillons par poste du contrat</caption>
              <thead><tr><th scope="col">Poste</th><th scope="col">Période</th><th scope="col">Cumul</th><th scope="col">Prévu</th></tr></thead>
              <tbody>
                {c.analyses.parPoste.map((x) => {
                  const prevu = c.engagements.find((e) => e.type === "Analyses" && e.poste === x.poste && e.prevu)?.prevu;
                  return (
                    <tr key={x.poste}>
                      <th scope="row">{x.poste}</th>
                      <td>{x.periode}</td>
                      <td>{x.cumul}{x.deduits > 0 ? ` (dont ${x.deduits} rattaché(s) d'après la date, poste non renseigné)` : ""}</td>
                      <td>{prevu ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="explication">Un échantillon = un prélèvement du cadre « Suivi des performances SOLREM » (eaux brutes ou traitées), rejet 2.</p>
      </section>

      <section className="carte" aria-labelledby="t-exploitation">
        <h2 id="t-exploitation">Exploitation</h2>
        <dl className="fiche">
          <dt>Relevés d&apos;exploitation</dt>
          <dd>{c.releves.total} relevé(s) sur {pluriel(c.releves.jours, "jour")}, dont {c.releves.solrem} par SOLREM</dd>
          <dt>Volume traité (compteur)</dt>
          <dd>{c.volume.m3 !== null && c.volume.de && c.volume.a ? `${nombre(c.volume.m3)} m³ (écart d'index entre le ${dateLongue(c.volume.de)} et le ${dateLongue(c.volume.a)})` : "Non calculable : moins de deux index du compteur."}</dd>
          <dt>Recirculations</dt>
          <dd>{c.recirculations.length === 0 ? "Aucune au journal." : c.recirculations.map((r) => `${dateCourte(r.date)} : ${r.titre}`).join(" ; ")}</dd>
          <dt>Voyants d&apos;alarme au rouge</dt>
          <dd>{c.releves.voyantsRouges.length === 0 ? "Aucun relevé." : c.releves.voyantsRouges.map((v) => `${dateCourte(v.date)} : ${v.voyant}`).join(" ; ")}</dd>
        </dl>
      </section>

      <section className="carte" aria-labelledby="t-maintenance">
        <h2 id="t-maintenance">Carnet de maintenance</h2>
        {c.maintenance.length === 0 ? (
          <p>Aucune intervention au carnet sur la période.</p>
        ) : (
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Interventions de maintenance de la période</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Équipement</th><th scope="col">Intervention</th><th scope="col">Résultat</th><th scope="col">Organisme</th></tr></thead>
              <tbody>
                {c.maintenance.map((m, i) => (
                  <tr key={i}><td>{dateLongue(m.date)}</td><td>{m.equipements.join(", ") || "—"}</td><td>{m.nature || "—"}</td><td>{m.resultat || "—"}</td><td>{m.organisme || "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="carte" aria-labelledby="t-journal">
        <h2 id="t-journal">Journal d&apos;exploitation de la période</h2>
        {c.journal.length === 0 ? (
          <p>Aucun événement.</p>
        ) : (
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Événements du journal de la période</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Événement</th><th scope="col">Statut</th></tr></thead>
              <tbody>
                {c.journal.map((e, i) => <tr key={i}><td>{dateLongue(e.date)}</td><td>{e.type || "—"}</td><td>{e.titre}</td><td>{e.statut || "—"}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="carte" aria-labelledby="t-jalons">
        <h2 id="t-jalons">Jalons et engagements au {dateLongue(c.periode.fin)}</h2>
        <div className="defilement">
          <table className="conformite">
            <caption className="sr">Jalons du contrat</caption>
            <thead><tr><th scope="col">Jalon</th><th scope="col">Prévu</th><th scope="col">Recalé</th><th scope="col">Réel</th><th scope="col">État</th></tr></thead>
            <tbody>
              {c.jalons.map((j) => <tr key={j.jalon}><th scope="row">{j.jalon}</th><td>{periodeJalon(j.prevu)}</td><td>{periodeJalon(j.recale)}</td><td>{periodeJalon(j.reel)}</td><td>{j.statut || "—"}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="defilement">
          <table className="conformite">
            <caption className="sr">Engagements du contrat</caption>
            <thead><tr><th scope="col">Engagement</th><th scope="col">Poste</th><th scope="col">Prévu</th><th scope="col">Constaté en cumul (application)</th><th scope="col">Statut (Airtable)</th></tr></thead>
            <tbody>
              {c.engagements.map((e) => (
                <tr key={e.nom}><th scope="row">{e.nom}</th><td>{e.poste || "—"}</td><td>{e.prevu !== null ? `${e.prevu} ${e.unite}` : "—"}</td><td>{e.constate ?? "—"}</td><td>{e.statut || "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default async function ReportingPage({ params }: { params: Promise<{ id: string }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!accesContrat(utilisateur, "consulter_contrat")) redirect("/");
  const { id } = await params;

  let reportings, contrat;
  try {
    [reportings, contrat] = await Promise.all([lireReportings(), lireContrat()]);
  } catch (e) {
    console.error("[reporting] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Contrat" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  const r = reportings.find((x) => x.id === id);
  const s = r ? contrat.situations.find((x) => x.id === r.situationId) : undefined;
  if (!r || !s) redirect("/contrat");
  const versions = reportings.filter((x) => x.situationId === r.situationId).sort((a, b) => b.version - a.version);
  const c = r.contenu;

  return (
    <>
      <div className="ecran-seulement">
        <EnTete utilisateur={utilisateur} actif="Contrat" />
      </div>
      <main className="tableau bilan">
        <div className="carte ecran-seulement bilan-choix">
          <Link href="/contrat" className="bouton-secondaire">Retour au contrat</Link>
          <Imprimer />
          <p className="explication">Dans la fenêtre d&apos;impression, choisir « Enregistrer au format PDF » pour joindre le reporting à la situation.</p>
          {versions.length > 1 && (
            <p>
              Versions :{" "}
              {versions.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && " · "}
                  {v.id === r.id ? <strong>v{v.version} ({v.statut})</strong> : <Link href={`/contrat/reporting/${v.id}`}>v{v.version} ({v.statut})</Link>}
                </span>
              ))}
            </p>
          )}
        </div>

        <header className="bilan-entete">
          <p className="bilan-emetteur">PENA Métaux, Mérignac — {TITRE_APP}</p>
          <h1>Reporting SOLREM intersituation — {s.nom}</h1>
          <p>
            Période du {dateLongue(r.debut)} au {dateLongue(r.fin)}{c ? ` (${c.periode.jours} jours)` : ""} · Version {r.version}, générée le {dateLongue(r.genereLe)} ·{" "}
            <strong>{r.statut}</strong>{r.reponseLe ? ` le ${dateLongue(r.reponseLe)}` : ""}
          </p>
          <p className="explication">
            Établi automatiquement à partir des données de l&apos;application (journal, passages, relevés, prélèvements, carnet de maintenance, contrat) telles qu&apos;elles étaient à la génération. Aucun nom de personne.
          </p>
        </header>

        {r.statut === "Correction demandée" && r.corrections && (
          <section className="carte" aria-labelledby="t-corrections">
            <h2 id="t-corrections">Corrections demandées par SOLREM</h2>
            <ul>{r.corrections.split("\n").map((x, i) => <li key={i}>{x}</li>)}</ul>
          </section>
        )}

        {c ? <Contenu c={c} /> : <p role="alert" className="alerte">Contenu du reporting illisible : générez une nouvelle version.</p>}

        <section className="carte" aria-labelledby="t-controles">
          <h2 id="t-controles">Contrôles de cohérence automatiques</h2>
          <p className="explication">
            Rapprochement de la situation avec le bordereau, les situations précédentes non refusées, les engagements et les données de la période. Les contrôles signalent ; ils ne décident pas. Indicateurs d&apos;avancement : appréciation, pas une règle du contrat.
          </p>
          {r.controles.length === 0 ? (
            <p>Aucun contrôle produit.</p>
          ) : (
            <div className="defilement">
              <table className="conformite table-controles">
                <caption className="sr">Contrôles de cohérence</caption>
                <colgroup><col className="col-controle" /><col className="col-resultat" /><col /></colgroup>
                <thead><tr><th scope="col">Contrôle</th><th scope="col">Résultat</th><th scope="col">Détail</th></tr></thead>
                <tbody>
                  {r.controles.map((x) => (
                    <tr key={x.code}>
                      <th scope="row">{x.libelle}</th>
                      <td className={CLASSE_STATUT[x.statut]}>{LIBELLES_STATUT_CONTROLE[x.statut]}</td>
                      <td className="note">{x.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {r.historique && (
          <section className="carte ecran-seulement" aria-labelledby="t-historique">
            <h2 id="t-historique">Historique de cette version</h2>
            <ul>{r.historique.split("\n").map((l, i) => <li key={i}>{l}</li>)}</ul>
          </section>
        )}
      </main>
    </>
  );
}
