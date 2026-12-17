"use client";

import { useActionState } from "react";
import { deciderSituation, deposerSituation, donnerAvis, regenererReporting, repondreReporting, type EtatContrat } from "./actions";
import { AVIS, DECISIONS } from "@/lib/contrat";

/** Poste proposé au dépôt (données sérialisables). */
export type PosteDepot = { id: string; poste: string; libelle: string; unite: string; forfait: boolean; pourMemoire: boolean; reste: string };

function Message({ etat }: { etat: EtatContrat }) {
  if (etat.statut === "repos") return null;
  if (etat.statut === "ok") return <p role="status" className="message-ok"><strong>{etat.message}</strong></p>;
  return (
    <div role="alert" className="alerte">
      {etat.message && <p>{etat.message}</p>}
      {etat.erreurs && <ul>{etat.erreurs.map((e) => <li key={e}>{e}</li>)}</ul>}
    </div>
  );
}

/** Dépôt de la situation mensuelle par SOLREM : PDF, numéro, date, montant HT, lignes par poste. */
export function DepotSituationForm({ numero, aujourdhui, postes }: { numero: number; aujourdhui: string; postes: PosteDepot[] }) {
  const [etat, action, enCours] = useActionState<EtatContrat, FormData>(deposerSituation, { statut: "repos" });
  const v = (c: string, d = "") => (etat.statut === "erreur" ? etat.valeurs?.[c] ?? d : d);
  return (
    <>
      <Message etat={etat} />
      <form action={action} className="formulaire" key={etat.envoi ?? 0} noValidate>
        <label htmlFor="pdf-situation">
          Situation (PDF, 5 Mo au plus)
          <input id="pdf-situation" name="pdf" type="file" accept="application/pdf,.pdf" required />
        </label>
        <div className="deux-colonnes">
          <label htmlFor="numero">
            N° de situation
            <input id="numero" name="numero" inputMode="numeric" defaultValue={v("numero", String(numero))} required />
          </label>
          <label htmlFor="date-situation">
            Date de la situation
            <input id="date-situation" name="date" type="date" max={aujourdhui} defaultValue={v("date", aujourdhui)} required />
          </label>
        </div>
        <label htmlFor="montant">
          Montant HT (€)
          <input id="montant" name="montantHT" inputMode="decimal" placeholder="10 914,00" defaultValue={v("montantHT")} required />
        </label>
        <fieldset>
          <legend>Détail par poste (remplir seulement les postes facturés)</legend>
          <p className="explication">Forfait : pourcentage du poste facturé sur cette situation (pas le cumul). Poste à l&apos;unité : quantité facturée. La somme des lignes est rapprochée du montant HT.</p>
          <div className="defilement">
            <table className="conformite lignes-depot">
              <caption className="sr">Lignes de la situation par poste du bordereau</caption>
              <thead><tr><th scope="col">Poste</th><th scope="col">Avancement (%) ou quantité</th><th scope="col">Montant HT (€)</th></tr></thead>
              <tbody>
                {postes.map((p) => {
                  const champ = p.forfait ? `avancement-${p.id}` : `quantite-${p.id}`;
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        {p.poste} {p.libelle}
                        <br /><span className="explication">{p.forfait ? "Forfait" : p.unite || "Unité"}{p.pourMemoire ? " · pour mémoire" : ""}{p.reste ? ` · ${p.reste}` : ""}</span>
                      </th>
                      <td>
                        <label className="sr" htmlFor={champ}>{p.forfait ? `Avancement facturé du poste ${p.poste} (%)` : `Quantité facturée du poste ${p.poste} (${p.unite})`}</label>
                        <input id={champ} name={champ} inputMode="decimal" defaultValue={v(champ)} placeholder={p.forfait ? "%" : p.unite} />
                      </td>
                      <td>
                        <label className="sr" htmlFor={`montant-${p.id}`}>Montant HT du poste {p.poste}</label>
                        <input id={`montant-${p.id}`} name={`montant-${p.id}`} inputMode="decimal" defaultValue={v(`montant-${p.id}`)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </fieldset>
        <label htmlFor="obs-situation">
          Observations (facultatif)
          <textarea id="obs-situation" name="observations" rows={3} maxLength={2000} defaultValue={v("observations")} />
        </label>
        {etat.statut === "erreur" && <p className="explication">Joignez de nouveau le PDF avant de renvoyer.</p>}
        <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Dépôt…" : "Déposer la situation"}</button>
      </form>
    </>
  );
}

/** Avis de l'administratrice. */
export function AvisForm({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState<EtatContrat, FormData>(donnerAvis, { statut: "repos" });
  return (
    <>
      <Message etat={etat} />
      {etat.statut !== "ok" && (
        // Clé renouvelée à chaque réponse : la saisie est reprise après une erreur (React vide le formulaire).
        <form action={action} className="formulaire" key={etat.envoi ?? 0}>
          <input type="hidden" name="id" value={id} />
          <fieldset>
            <legend>Avis</legend>
            {AVIS.map((a) => <label key={a} className="choix-option"><input type="radio" name="avis" value={a} required defaultChecked={etat.valeurs?.avis === a} /> {a}</label>)}
          </fieldset>
          <label>
            Commentaire (obligatoire si l&apos;avis est réservé ou défavorable ; visible de PENA et de SOLREM)
            <textarea name="commentaire" rows={3} maxLength={2000} defaultValue={etat.valeurs?.commentaire ?? ""} />
          </label>
          <p className="explication">L&apos;avis ne se modifie pas après enregistrement.</p>
          <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer l'avis"}</button>
        </form>
      )}
    </>
  );
}

/** Réponse de SOLREM au reporting de la période. */
export function ReponseReportingForm({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState<EtatContrat, FormData>(repondreReporting, { statut: "repos" });
  return (
    <>
      <Message etat={etat} />
      {etat.statut !== "ok" && (
        <form action={action} className="formulaire" key={etat.envoi ?? 0}>
          <input type="hidden" name="id" value={id} />
          <fieldset>
            <legend>Votre réponse</legend>
            <label className="choix-option"><input type="radio" name="reponse" value="confirmer" required defaultChecked={etat.valeurs?.reponse === "confirmer"} /> Je confirme le reporting</label>
            <label className="choix-option"><input type="radio" name="reponse" value="corriger" required defaultChecked={etat.valeurs?.reponse === "corriger"} /> Je demande une correction</label>
          </fieldset>
          <label>
            Corrections demandées (une par ligne, avec le motif ; obligatoire pour une correction)
            <textarea name="corrections" rows={4} maxLength={4000} defaultValue={etat.valeurs?.corrections ?? ""} placeholder={"Exemple : présence du 24/11 non comptée, passage réalisé l'après-midi"} />
          </label>
          <p className="explication">La réponse ne se modifie pas. Après une demande de correction, l&apos;administratrice corrige les données et vous soumet une nouvelle version.</p>
          <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Envoyer ma réponse"}</button>
        </form>
      )}
    </>
  );
}

/** Nouvelle version du reporting (administratrice). */
export function RegenerationForm({ id, premiere }: { id: string; premiere: boolean }) {
  const [etat, action, enCours] = useActionState<EtatContrat, FormData>(regenererReporting, { statut: "repos" });
  return (
    <>
      <Message etat={etat} />
      {etat.statut !== "ok" && (
        <form action={action} className="formulaire" key={etat.envoi ?? 0}>
          <input type="hidden" name="id" value={id} />
          <label>
            {premiere ? "Note (facultatif)" : "Ce qui a été corrigé (obligatoire, transmis à SOLREM)"}
            <textarea name="motif" rows={3} maxLength={2000} defaultValue={etat.valeurs?.motif ?? ""} />
          </label>
          <p className="explication">Les données sont relues dans Airtable au moment de la génération. La version précédente est conservée et marquée « Remplacé ».</p>
          <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Génération…" : premiere ? "Générer le reporting" : "Générer une nouvelle version"}</button>
        </form>
      )}
    </>
  );
}

/** Décision finale du pilotage PENA. */
export function DecisionForm({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState<EtatContrat, FormData>(deciderSituation, { statut: "repos" });
  return (
    <>
      <Message etat={etat} />
      {etat.statut !== "ok" && (
        <form action={action} className="formulaire" key={etat.envoi ?? 0}>
          <input type="hidden" name="id" value={id} />
          <fieldset>
            <legend>Bon à payer</legend>
            {DECISIONS.map((d) => <label key={d} className="choix-option"><input type="radio" name="decision" value={d} required defaultChecked={etat.valeurs?.decision === d} /> {d}</label>)}
          </fieldset>
          <label>
            Motif (obligatoire pour une validation avec réserve ou un refus ; transmis à SOLREM)
            <textarea name="motif" rows={3} maxLength={2000} defaultValue={etat.valeurs?.motif ?? ""} />
          </label>
          <p className="explication">La décision ne se modifie pas après enregistrement.</p>
          <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer la décision"}</button>
        </form>
      )}
    </>
  );
}
