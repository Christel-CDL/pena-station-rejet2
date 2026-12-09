"use client";

import { useActionState } from "react";
import Link from "next/link";
import { deposerRapport, type EtatDepot } from "./actions";
import { CADRES_DEPOT, POINTS_DEPOT, TYPES_DEPOT } from "@/lib/depot-rapport";

export type ParametreDepot = { id: string; nom: string; unite: string; uniteDefaut: string };

export function DepotForm({ parametres, aujourdhui }: { parametres: ParametreDepot[]; aujourdhui: string }) {
  const [etat, action, enCours] = useActionState<EtatDepot, FormData>(deposerRapport, { statut: "repos" });
  return (
    <>
      {etat.statut === "ok" && (
        <div className="confirmation" role="status" aria-live="polite">
          <p className="message-ok"><strong>{etat.message}</strong></p>
          <p>Vous pouvez déposer un autre rapport ci-dessous.</p>
        </div>
      )}
      {/* Clé renouvelée à chaque réponse : le formulaire reprend la saisie (erreur) ou se vide (réussite). */}
      <Champs key={etat.envoi ?? 0} etat={etat} action={action} enCours={enCours} parametres={parametres} aujourdhui={aujourdhui} />
    </>
  );
}

function Champs({
  etat,
  action,
  enCours,
  parametres,
  aujourdhui,
}: {
  etat: EtatDepot;
  action: (f: FormData) => void;
  enCours: boolean;
  parametres: ParametreDepot[];
  aujourdhui: string;
}) {
  const v = (cle: string, defaut = "") => (etat.statut === "erreur" ? etat.valeurs?.[cle] ?? defaut : defaut);
  return (
    <form action={action} className="formulaire saisie depot" noValidate>
      {etat.statut === "erreur" && (
        <div role="alert" className="alerte">
          <p><strong>Le rapport n&apos;a pas été déposé.</strong></p>
          <ul>{etat.erreurs?.map((e) => <li key={e}>{e}</li>)}</ul>
          <p>Joignez de nouveau le PDF avant de renvoyer.</p>
        </div>
      )}

      <section aria-labelledby="t-rapport" className="saisie-bloc">
        <h2 id="t-rapport">Rapport du laboratoire</h2>
        <label htmlFor="pdf">
          Rapport (PDF, 5 Mo au plus)
          <input id="pdf" name="pdf" type="file" accept="application/pdf,.pdf" required />
        </label>
        <div className="deux-colonnes">
          <label htmlFor="laboratoire">
            Laboratoire
            <input id="laboratoire" name="laboratoire" defaultValue={v("laboratoire", "LPL")} required autoComplete="off" />
          </label>
          <label htmlFor="numeroRapport">
            N° de dossier ou de rapport
            <input id="numeroRapport" name="numeroRapport" defaultValue={v("numeroRapport")} required autoComplete="off" inputMode="text" />
          </label>
        </div>
        <p className="aide">Le n° de dossier sert à refuser un rapport déjà enregistré. LPL : un n° de dossier par échantillon (entrée et sortie se déposent séparément).</p>
      </section>

      <section aria-labelledby="t-prel" className="saisie-bloc">
        <h2 id="t-prel">Prélèvement</h2>
        <div className="deux-colonnes">
          <label htmlFor="date">
            Date de fin de prélèvement
            <input id="date" name="date" type="date" defaultValue={v("date")} max={aujourdhui} required />
          </label>
          <label htmlFor="point">
            Point de prélèvement
            <select id="point" name="point" defaultValue={v("point", POINTS_DEPOT[0])}>
              {POINTS_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="type">
            Type
            <select id="type" name="type" defaultValue={v("type", TYPES_DEPOT[0])}>
              {TYPES_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="cadre">
            Cadre
            <select id="cadre" name="cadre" defaultValue={v("cadre", CADRES_DEPOT[0])}>
              {CADRES_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="volume24h">
            Volume mesuré sur 24 h (m³)
            <input id="volume24h" name="volume24h" inputMode="decimal" defaultValue={v("volume24h")} autoComplete="off" />
          </label>
          <label htmlFor="debitM3h">
            Débit de traitement (m³/h), si connu
            <input id="debitM3h" name="debitM3h" inputMode="decimal" defaultValue={v("debitM3h")} autoComplete="off" />
          </label>
        </div>
        <label htmlFor="observations">
          Observations
          <textarea id="observations" name="observations" rows={2} defaultValue={v("observations")} />
        </label>
      </section>

      <section aria-labelledby="t-valeurs" className="saisie-bloc">
        <h2 id="t-valeurs">Résultats lus sur le rapport</h2>
        <p className="aide">
          Recopiez la valeur telle qu&apos;elle figure sur le rapport (« 105 », « 0,75 », « &lt;5 ») et choisissez l&apos;unité du rapport.
          Une valeur « &lt; LQ » reste « &lt; LQ ». Laissez vide un paramètre non analysé.
        </p>
        <table className="table-depot">
          <caption className="sr-only">Valeurs par paramètre</caption>
          <thead><tr><th scope="col">Paramètre</th><th scope="col">Valeur</th><th scope="col">Unité du rapport</th></tr></thead>
          <tbody>
            {parametres.map((p) => (
              <tr key={p.id}>
                <th scope="row"><label htmlFor={`v_${p.id}`}>{p.nom}</label></th>
                <td><input id={`v_${p.id}`} name={`v_${p.id}`} inputMode="decimal" defaultValue={v(`v_${p.id}`)} autoComplete="off" /></td>
                <td>
                  {p.unite === "mg/L" ? (
                    <select name={`u_${p.id}`} aria-label={`Unité pour ${p.nom}`} defaultValue={v(`u_${p.id}`, p.uniteDefaut)}>
                      <option value="mg/L">mg/L</option>
                      <option value="µg/L">µg/L</option>
                    </select>
                  ) : (
                    <span>{p.unite}<input type="hidden" name={`u_${p.id}`} value={p.unite} /></span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <button type="submit" className="bouton-principal" disabled={enCours}>{enCours ? "Dépôt en cours…" : "Déposer le rapport"}</button>
      <p className="aide">Le prélèvement est créé « à valider » : il n&apos;entre dans les tableaux de bord qu&apos;après contrôle par l&apos;administratrice (<Link href="/validation">onglet Validation</Link>).</p>
    </form>
  );
}
