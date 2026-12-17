import { Fragment } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { accesContrat } from "@/lib/auth/roles";
import { lireContrat } from "@/lib/airtable/contrat";
import { lireReportings } from "@/lib/airtable/reporting";
import { maintenantParis } from "@/lib/passages-regles";
import { LIBELLES_ETAPE, estForfait, etape, prochainNumero, synthese, trierPostes, type Jalon, type Situation } from "@/lib/contrat";
import { bilanControles, lignesAnterieures, versionCourante, type Reporting } from "@/lib/reporting";
import { dateLongue, pourcent } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { Fenetre } from "@/components/Fenetre";
import { AvisForm, DecisionForm, DepotSituationForm, RegenerationForm, ReponseReportingForm, type PosteDepot } from "./Formulaires";

// Onglet Contrat (maquettes/Contrat.dc.html ; décisions du 09/12/2026).
// Visible de l'administratrice, du pilotage PENA et des comptes SOLREM ; ni des opérateurs terrain PENA
// ni des comptes en lecture. Seule l'administratrice modifie le contrat (dans Airtable).

const CONFIRMATIONS: Record<string, string> = {
  avis: "Avis enregistré.",
  decision: "Décision enregistrée.",
  confirme: "Reporting confirmé.",
  correction: "Demande de correction enregistrée.",
  reporting: "Nouvelle version du reporting générée et soumise à SOLREM.",
};
const COURRIEL: Record<string, string> = {
  envoye: " Les personnes concernées ont été prévenues par e-mail.",
  aucun: " Aucun compte actif à prévenir : signalez-le directement.",
  echec: " L'e-mail n'a pas pu être envoyé : prévenez directement les personnes concernées.",
};
const euros = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n));
const date = (iso: string) => (iso ? dateLongue(iso) : "");
const periode = (debut: string, fin: string) => (debut || fin ? [date(debut), date(fin)].filter(Boolean).join(" – ") : "—");

function recaleOuReel(j: Jalon): string {
  if (j.debutReel || j.finReelle) return `Réel : ${periode(j.debutReel, j.finReelle)}`;
  if (j.debutRecale || j.finRecalee) return `Recalé : ${periode(j.debutRecale, j.finRecalee)}`;
  return "—";
}

function CelluleDecision({ s }: { s: Situation }) {
  return (
    <>
      {s.bonAPayer}
      {s.motifDecision && <><br /><span className="explication">{s.motifDecision}</span></>}
      {s.decisionLe && <><br /><span className="explication">le {date(s.decisionLe)}</span></>}
    </>
  );
}

export default async function ContratPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!accesContrat(utilisateur, "consulter_contrat")) redirect("/");

  const peutDeposer = accesContrat(utilisateur, "deposer_situation");
  const peutAviser = accesContrat(utilisateur, "aviser_situation");
  const peutDecider = accesContrat(utilisateur, "decider_situation");
  const aujourdhui = maintenantParis().date;
  const sp = await searchParams;
  // Confirmation après un avis ou une décision : codes fixes, aucun texte repris de l'URL.
  const confirmation = typeof sp.ok === "string" && Object.hasOwn(CONFIRMATIONS, sp.ok) ? CONFIRMATIONS[sp.ok] + (COURRIEL[String(sp.courriel)] ?? "") : null;

  let d;
  let reportings: Reporting[] = [];
  let reportingsLus = true;
  try {
    d = await lireContrat();
    try {
      reportings = await lireReportings();
    } catch (e) {
      reportingsLus = false;
      console.error("[contrat] reportings illisibles :", e instanceof Error ? e.message : "erreur inconnue");
    }
  } catch (e) {
    console.error("[contrat] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Contrat" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const postes = trierPostes(d.postes);
  const chiffres = postes.filter((p) => !p.pourMemoire);
  const memoire = postes.filter((p) => p.pourMemoire);
  const situations = [...d.situations].sort((a, b) => b.date.localeCompare(a.date) || b.nom.localeCompare(a.nom));
  const s = synthese(postes, d.situations);
  // Cumul déjà facturé par poste (situations non refusées), affiché au dépôt.
  const anterieures = lignesAnterieures("", d.situations, d.lignes, postes);
  const nf = (x: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(x);
  const postesDepot: PosteDepot[] = postes.map((p) => {
    const avant = anterieures.filter((x) => x.poste === p.poste);
    const forfait = estForfait(p);
    const cumul = avant.reduce((t, x) => t + ((forfait ? x.avancement : x.quantite) ?? 0), 0);
    const reste = forfait
      ? cumul > 0 ? `déjà facturé ${nf(cumul * 100)} %` : ""
      : p.quantite ? `déjà facturé ${nf(cumul)} sur ${nf(p.quantite)}` : cumul > 0 ? `déjà facturé ${nf(cumul)}` : "";
    return { id: p.id, poste: p.poste, libelle: p.libelle, unite: p.unite ?? "", forfait, pourMemoire: p.pourMemoire, reste };
  });
  const enRetard = d.jalons.filter((j) => j.statut === "En retard" || (j.debutRecale && j.debutPrevu && j.debutRecale > j.debutPrevu));

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Contrat" />
      <main className="tableau">
        {confirmation && <p role="status" className="message-ok carte"><strong>{confirmation}</strong></p>}
        <section className="carte" aria-labelledby="t-contrat">
          <h1 id="t-contrat">Contrat SOLREM · offre SRM 2604128</h1>
          <p className="carte-note">Visible de PENA, de SOLREM et de l&apos;administratrice. Le contrat n&apos;est modifié que par l&apos;administratrice.</p>
          <div className="contrat-chiffres">
            <div className="contrat-chiffre"><p className="contrat-libelle">Montant commandé</p><p className="contrat-valeur">{euros(s.commande)} HT</p><p className="carte-note">hors postes pour mémoire</p></div>
            <div className="contrat-chiffre"><p className="contrat-libelle">Facturé (bons à payer accordés)</p><p className="contrat-valeur">{euros(s.facture)} HT</p><p className="carte-note">{s.situationsPayables} situation{s.situationsPayables > 1 ? "s" : ""}{s.partFacturee !== null ? ` · ${pourcent(s.partFacturee)} du marché` : ""}</p></div>
            <div className="contrat-chiffre"><p className="contrat-libelle">Reste à facturer</p><p className="contrat-valeur">{euros(s.reste)} HT</p></div>
            <div className="contrat-chiffre"><p className="contrat-libelle">Situations en cours d&apos;examen</p><p className="contrat-valeur">{s.enCours}</p>{enRetard.length > 0 && <p className="carte-note">Jalon décalé : {enRetard.map((j) => j.jalon.split(".")[0]).join(", ")}</p>}</div>
          </div>
        </section>

        <section className="carte" aria-labelledby="t-situations">
          <div className="carte-titre-actions">
            <h2 id="t-situations">Situations de travaux</h2>
            {peutDeposer && (
              <Fenetre libelle="Déposer la situation du mois" titre="Déposer une situation" classeBouton="bouton" large>
                <p className="explication">Au dépôt, l&apos;application génère le reporting de la période écoulée depuis la situation précédente : vous le confirmez ou demandez une correction. Suivent les contrôles de cohérence, l&apos;avis de l&apos;administratrice et la décision du pilotage PENA. Vous êtes prévenu(e) par e-mail de la décision.</p>
                <DepotSituationForm numero={prochainNumero(d.situations)} aujourdhui={aujourdhui} postes={postesDepot} />
              </Fenetre>
            )}
          </div>
          {situations.length === 0 ? (
            <p>Aucune situation enregistrée.</p>
          ) : (
            <div className="defilement">
              <table className="conformite">
                <caption className="sr">Situations de travaux, de la plus récente à la plus ancienne</caption>
                <thead>
                  <tr><th scope="col">Situation</th><th scope="col">Date</th><th scope="col">Montant HT</th><th scope="col">Étape</th><th scope="col">Reporting de la période</th><th scope="col">Avis de l&apos;administratrice</th><th scope="col">Bon à payer (PENA)</th></tr>
                </thead>
                <tbody>
                  {situations.map((x) => {
                    const rep = versionCourante(reportings, x.id);
                    const e = etape(x, rep?.statut ?? null);
                    // Situations antérieures au circuit du 17/12/2026, déjà décidées : pas de reporting.
                    const ancienne = !rep && e === "decidee";
                    const bc = rep ? bilanControles(rep.controles) : null;
                    return (
                      <Fragment key={x.id}>
                      <tr className="avec-actions">
                        <th scope="row">{x.nom}</th>
                        <td>{date(x.date) || "—"}</td>
                        <td>{euros(x.montantHT)}</td>
                        <td>{ancienne ? "Décidée" : LIBELLES_ETAPE[e]}</td>
                        <td>
                          {rep ? (
                            <>
                              <a href={`/contrat/reporting/${rep.id}`}>Version {rep.version}<span className="sr"> du reporting de la {x.nom}</span></a> · {rep.statut}
                              {bc && <><br /><span className="explication">{bc.ecarts + bc.aVerifier === 0 ? "Contrôles : aucun écart" : `Contrôles : ${bc.ecarts} écart(s), ${bc.aVerifier} à vérifier`}</span></>}
                            </>
                          ) : ancienne ? "—" : reportingsLus ? "Non généré" : "Illisible"}
                        </td>
                        <td>
                          {x.avis ?? (e === "decidee" ? "—" : "Attendu")}
                          {x.commentaireAvis && <><br /><span className="explication">{x.commentaireAvis}</span></>}
                        </td>
                        <td><CelluleDecision s={x} /></td>
                      </tr>
                      <tr className="ligne-actions">
                        <td colSpan={7}>
                          <div className="contrat-actions" role="group" aria-label={`Pièces et suite de la ${x.nom}`}>
                            {x.pdf && <a className="bouton-secondaire" href={x.pdf.url} target="_blank" rel="noopener noreferrer">PDF<span className="sr"> de la {x.nom}</span></a>}
                            {peutDeposer && e === "confirmation_solrem" && rep && (
                              <Fenetre libelle="Confirmer le reporting" titre={`Reporting : ${x.nom}`}>
                                <p>Version {rep.version} du reporting de la période. <a href={`/contrat/reporting/${rep.id}`}>Lire le reporting</a> avant de répondre.</p>
                                <ReponseReportingForm id={x.id} />
                              </Fenetre>
                            )}
                            {peutAviser && reportingsLus && (e === "reporting_a_generer" || e === "correction_demandee" || e === "confirmation_solrem" || e === "avis_attendu") && (
                              <Fenetre libelle={rep ? "Nouvelle version du reporting" : "Générer le reporting"} titre={`Reporting : ${x.nom}`}>
                                {rep?.statut === "Correction demandée" && rep.corrections && (
                                  <><p>Corrections demandées par SOLREM :</p><ul>{rep.corrections.split("\n").map((c, i) => <li key={i}>{c}</li>)}</ul></>
                                )}
                                <RegenerationForm id={x.id} premiere={!rep} />
                              </Fenetre>
                            )}
                            {peutAviser && e === "avis_attendu" && (
                              <Fenetre libelle="Donner mon avis" titre={`Avis : ${x.nom}`}>
                                {rep && <p>Reporting version {rep.version}, confirmé par SOLREM. <a href={`/contrat/reporting/${rep.id}`}>Relire le reporting et les contrôles</a>.</p>}
                                <AvisForm id={x.id} />
                              </Fenetre>
                            )}
                            {peutDecider && e !== "decidee" && (
                              <Fenetre libelle="Décider" titre={`Bon à payer : ${x.nom}`}>
                                {x.avis ? (
                                  <p>Avis de l&apos;administratrice : <strong>{x.avis}</strong>{x.commentaireAvis ? ` — ${x.commentaireAvis}` : ""}</p>
                                ) : (
                                  <p className="alerte">Avis de l&apos;administratrice non donné{rep?.statut === "Confirmé par SOLREM" ? "" : " et reporting non confirmé par SOLREM"} : votre décision le mentionnera dans l&apos;historique.</p>
                                )}
                                {rep && <p><a href={`/contrat/reporting/${rep.id}`}>Reporting de la période (version {rep.version}, {rep.statut.toLowerCase()})</a></p>}
                                <DecisionForm id={x.id} />
                              </Fenetre>
                            )}
                            {x.historique && (
                              <Fenetre libelle="Historique" titre={`Historique : ${x.nom}`}>
                                <ul>{x.historique.split("\n").map((l, i) => <li key={i}>{l}</li>)}</ul>
                              </Fenetre>
                            )}
                          </div>
                        </td>
                      </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="explication">Circuit (décisions des 09/12 et 17/12/2026) : dépôt par SOLREM avec le détail par poste → reporting de la période soumis à SOLREM (confirmation, ou correction puis nouvelle version) → contrôles de cohérence automatiques → avis de l&apos;administratrice → décision finale du pilotage PENA, qui peut aussi décider sans l&apos;avis (mentionné dans l&apos;historique). Motif obligatoire pour un avis réservé ou défavorable et pour une validation avec réserve ou un refus. Aucune étape ne se modifie après coup ; les versions du reporting sont conservées.</p>
        </section>

        <section className="carte" aria-labelledby="t-postes">
          <h2 id="t-postes">Postes du bordereau</h2>
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Postes du bordereau, montant et cumul facturé</caption>
              <thead><tr><th scope="col">Poste</th><th scope="col">Libellé</th><th scope="col">Montant HT</th><th scope="col">Facturé HT</th><th scope="col">Avancement</th></tr></thead>
              <tbody>
                {chiffres.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{p.poste}</th>
                    <td>{p.libelle}</td>
                    <td>{euros(p.montant)}</td>
                    <td>{euros(p.facture)}</td>
                    <td>{p.montant ? pourcent((p.facture / p.montant) * 100) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {memoire.length > 0 && (
            <p className="explication">Postes pour mémoire (sans montant) : {memoire.map((p) => `${p.poste} ${p.libelle}`).join(" ; ")}.</p>
          )}
        </section>

        <section className="carte" aria-labelledby="t-jalons">
          <div className="carte-titre-actions">
            <h2 id="t-jalons">Jalons</h2>
            {d.engagements.length > 0 && (
              <Fenetre libelle="Engagements du contrat" titre="Engagements du contrat" large>
                <div className="defilement">
                  <table className="conformite">
                    <caption className="sr">Engagements vérifiables du contrat</caption>
                    <thead><tr><th scope="col">Engagement</th><th scope="col">Type</th><th scope="col">Prévu</th><th scope="col">Réalisé</th><th scope="col">Statut</th></tr></thead>
                    <tbody>
                      {d.engagements.map((e) => (
                        <tr key={e.id}><th scope="row">{e.nom}</th><td>{e.type || "—"}</td><td>{e.prevu || "—"}</td><td>{e.realise || "—"}{e.dateConstat ? ` (${date(e.dateConstat)})` : ""}</td><td>{e.statut || "—"}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Fenetre>
            )}
          </div>
          <div className="defilement">
            <table className="conformite">
              <caption className="sr">Jalons du contrat : prévu, recalé ou réel, état</caption>
              <thead><tr><th scope="col">Jalon</th><th scope="col">Prévu</th><th scope="col">Recalé / réel</th><th scope="col">État</th></tr></thead>
              <tbody>
                {[...d.jalons].sort((a, b) => a.jalon.localeCompare(b.jalon, "fr", { numeric: true })).map((j) => (
                  <tr key={j.id}>
                    <th scope="row">{j.jalon}</th>
                    <td>{periode(j.debutPrevu, j.finPrevue)}</td>
                    <td>{recaleOuReel(j)}{j.cause && <><br /><span className="explication">{j.cause}</span></>}</td>
                    <td>{j.statut || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
