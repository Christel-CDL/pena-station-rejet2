"use client";

import { useActionState } from "react";
import { deciderSituation, deposerSituation, donnerAvis, type EtatContrat } from "./actions";
import { AVIS, DECISIONS } from "@/lib/contrat";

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

/** Dépôt de la situation mensuelle par SOLREM : PDF, numéro, date, montant HT. */
export function DepotSituationForm({ numero, aujourdhui }: { numero: number; aujourdhui: string }) {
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
