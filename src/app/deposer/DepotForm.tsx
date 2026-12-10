"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { deposerRapport, lireRapportPdf, type EtatDepot, type ResultatLecture } from "./actions";
import { CADRES_DEPOT, POINTS_DEPOT, TYPES_DEPOT } from "@/lib/depot-rapport";

export type ParametreDepot = { id: string; nom: string; unite: string; uniteDefaut: string };

/**
 * Dépôt d'un rapport : le PDF choisi est lu automatiquement (rapports Eurofins et LPL, PDF texte) et le formulaire est
 * prérempli, échantillon par échantillon ; tout reste modifiable et le prélèvement est créé « à valider » (demande du 10/12/2026).
 */
export function DepotForm({ parametres, aujourdhui }: { parametres: ParametreDepot[]; aujourdhui: string }) {
  const [etat, setEtat] = useState<EtatDepot>({ statut: "repos" });
  const [enCours, startDepot] = useTransition();
  const [lecture, setLecture] = useState<ResultatLecture | null>(null);
  const [enLecture, startLecture] = useTransition();
  const [choisi, setChoisi] = useState<number | null>(null);
  const [deposes, setDeposes] = useState<number[]>([]);
  const [prefill, setPrefill] = useState<Record<string, string>>({});
  const [cle, setCle] = useState(0);
  const fichier = useRef<HTMLInputElement>(null);

  const appliquer = (i: number, l: ResultatLecture | null = lecture) => {
    if (l?.statut !== "ok") return;
    setPrefill(l.echantillons[i].champs);
    setChoisi(i);
    setCle((c) => c + 1);
  };

  const lire = (f: File | undefined) => {
    setLecture(null);
    setChoisi(null);
    setDeposes([]);
    setEtat({ statut: "repos" });
    if (!f) return;
    const fd = new FormData();
    fd.append("pdf", f);
    startLecture(async () => {
      const r = await lireRapportPdf(fd);
      setLecture(r);
      if (r.statut === "ok") {
        const i = r.echantillons.findIndex((e) => e.deja.length === 0);
        appliquer(i >= 0 ? i : 0, r);
      }
    });
  };

  const soumettre = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startDepot(async () => {
      const r = await deposerRapport(etat, fd);
      if (r.statut !== "ok") {
        setEtat(r); // la saisie et le PDF restent en place
        return;
      }
      const faits = choisi !== null ? [...deposes, choisi] : deposes;
      const suivant = lecture?.statut === "ok" ? lecture.echantillons.findIndex((e, i) => !faits.includes(i) && e.deja.length === 0) : -1;
      setDeposes(faits);
      if (suivant >= 0 && lecture?.statut === "ok") {
        appliquer(suivant);
        setEtat({ ...r, message: `${r.message} Formulaire rempli avec l'échantillon suivant (${lecture.echantillons[suivant].libelle}) : vérifiez, puis déposez.` });
      } else {
        if (fichier.current) fichier.current.value = "";
        setLecture(null);
        setChoisi(null);
        setDeposes([]);
        setPrefill({});
        setCle((c) => c + 1);
        setEtat({ ...r, message: `${r.message} Vous pouvez déposer un autre rapport ci-dessous.` });
      }
    });
  };

  const echantillon = lecture?.statut === "ok" && choisi !== null ? lecture.echantillons[choisi] : null;

  return (
    <>
      {etat.statut === "ok" && (
        <div className="confirmation" role="status" aria-live="polite">
          <p className="message-ok"><strong>{etat.message}</strong></p>
        </div>
      )}
      <form onSubmit={soumettre} className="formulaire saisie depot" noValidate>
        {etat.statut === "erreur" && (
          <div role="alert" className="alerte">
            <p><strong>Le rapport n&apos;a pas été déposé.</strong></p>
            <ul>{etat.erreurs?.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}

        <section aria-labelledby="t-rapport" className="saisie-bloc">
          <h2 id="t-rapport">Rapport du laboratoire</h2>
          <label htmlFor="pdf">
            Rapport (PDF, 5 Mo au plus)
            <input ref={fichier} id="pdf" name="pdf" type="file" accept="application/pdf,.pdf" required onChange={(e) => lire(e.currentTarget.files?.[0])} />
          </label>
          <p className="aide">Les rapports Eurofins et LPL sont lus automatiquement : le formulaire se remplit, vous vérifiez chaque valeur sur le PDF avant de déposer.</p>

          {enLecture && <p role="status" className="lecture-rapport">Lecture du rapport…</p>}
          {!enLecture && lecture?.statut === "erreur" && <p role="alert" className="alerte">{lecture.message}</p>}
          {!enLecture && lecture?.statut === "ok" && (
            <div className="lecture-rapport" role="status" aria-live="polite">
              <p>
                <strong>Rapport {lecture.laboratoire}{lecture.numeroRapport ? ` n° ${lecture.numeroRapport}` : ""} lu automatiquement : {lecture.echantillons.length} échantillon{lecture.echantillons.length > 1 ? "s" : ""}.</strong>{" "}
                Contrôlez les valeurs sur le PDF : la lecture propose, elle ne valide pas.
              </p>
              {lecture.echantillons.length > 1 && (
                <fieldset className="choix-echantillon">
                  <legend>Échantillon à déposer (un dépôt par échantillon, le PDF reste joint)</legend>
                  {lecture.echantillons.map((e, i) => (
                    <button
                      key={e.libelle}
                      type="button"
                      className="pastille"
                      aria-pressed={choisi === i}
                      onClick={() => appliquer(i)}
                    >
                      {e.libelle} ({e.repris} résultat{e.repris > 1 ? "s" : ""})
                      {deposes.includes(i) ? " · déposé" : e.deja.length > 0 ? " · déjà enregistré" : ""}
                    </button>
                  ))}
                </fieldset>
              )}
              {echantillon && echantillon.deja.length > 0 && (
                <p className="alerte">Déjà enregistré : {echantillon.deja.join(" ")}</p>
              )}
              {lecture.avertissements.length > 0 && (
                <ul className="avertissements">{lecture.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
              )}
              {echantillon && echantillon.ignores.length > 0 && (
                <p className="aide">Lus mais non repris (paramètre ou unité absents de l&apos;app) : {echantillon.ignores.join(", ")}.</p>
              )}
              {lecture.nonRepris.length > 0 && (
                <p className="aide">Paramètres du rapport hors liste de l&apos;app, non repris : {lecture.nonRepris.join(", ")}.</p>
              )}
            </div>
          )}
        </section>

        <Champs key={cle} prefill={prefill} parametres={parametres} aujourdhui={aujourdhui} />

        <button type="submit" className="bouton-principal" disabled={enCours || enLecture}>{enCours ? "Dépôt en cours…" : "Déposer le rapport"}</button>
        <p className="aide">Le prélèvement est créé « à valider » : il n&apos;entre dans les tableaux de bord qu&apos;après contrôle par l&apos;administratrice (<Link href="/validation">onglet Validation</Link>).</p>
      </form>
    </>
  );
}

function Champs({ prefill, parametres, aujourdhui }: { prefill: Record<string, string>; parametres: ParametreDepot[]; aujourdhui: string }) {
  const v = (cle: string, defaut = "") => prefill[cle] ?? defaut;
  const lu = (cle: string) => (prefill[cle] !== undefined ? "champ-lu" : undefined);
  return (
    <>
      <section aria-labelledby="t-ident" className="saisie-bloc">
        <h2 id="t-ident">Identification</h2>
        <div className="deux-colonnes">
          <label htmlFor="laboratoire">
            Laboratoire
            <input id="laboratoire" name="laboratoire" className={lu("laboratoire")} defaultValue={v("laboratoire", "LPL")} required autoComplete="off" />
          </label>
          <label htmlFor="numeroRapport">
            N° de dossier ou de rapport
            <input id="numeroRapport" name="numeroRapport" className={lu("numeroRapport")} defaultValue={v("numeroRapport")} required autoComplete="off" inputMode="text" />
          </label>
        </div>
        <p className="aide">Le n° de dossier sert à refuser un rapport déjà enregistré au même point. LPL : un n° de dossier par échantillon. Eurofins : un n° pour les eaux traitées et les eaux brutes, déposées séparément.</p>
      </section>

      <section aria-labelledby="t-prel" className="saisie-bloc">
        <h2 id="t-prel">Prélèvement</h2>
        <div className="deux-colonnes">
          <label htmlFor="date">
            Date de fin de prélèvement
            <input id="date" name="date" type="date" className={lu("date")} defaultValue={v("date")} max={aujourdhui} required />
          </label>
          <label htmlFor="point">
            Point de prélèvement
            <select id="point" name="point" className={lu("point")} defaultValue={v("point", POINTS_DEPOT[0])}>
              {POINTS_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="type">
            Type
            <select id="type" name="type" className={lu("type")} defaultValue={v("type", TYPES_DEPOT[0]) || TYPES_DEPOT[0]}>
              {TYPES_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="cadre">
            Cadre
            <select id="cadre" name="cadre" className={lu("cadre")} defaultValue={v("cadre", CADRES_DEPOT[0])}>
              {CADRES_DEPOT.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label htmlFor="volume24h">
            Volume mesuré sur 24 h (m³)
            <input id="volume24h" name="volume24h" inputMode="decimal" className={lu("volume24h")} defaultValue={v("volume24h")} autoComplete="off" />
          </label>
          <label htmlFor="debitM3h">
            Débit de traitement (m³/h), si connu
            <input id="debitM3h" name="debitM3h" inputMode="decimal" className={lu("debitM3h")} defaultValue={v("debitM3h")} autoComplete="off" />
          </label>
        </div>
        <label htmlFor="observations">
          Observations
          <textarea id="observations" name="observations" rows={3} className={lu("observations")} defaultValue={v("observations")} />
        </label>
      </section>

      <section aria-labelledby="t-valeurs" className="saisie-bloc">
        <h2 id="t-valeurs">Résultats lus sur le rapport</h2>
        <p className="aide">
          Valeur telle qu&apos;elle figure sur le rapport (« 105 », « 0,75 », « &lt;5 ») et unité du rapport. Une valeur « &lt; LQ » reste « &lt; LQ ».
          Réserves Eurofins conservées devant la valeur : ▲ accréditation retirée, # délai d&apos;analyse dépassé (« ▲ # 7,1 »). Laissez vide un paramètre non analysé.
          Fond vert : valeur lue automatiquement.
        </p>
        <table className="table-depot">
          <caption className="sr-only">Valeurs par paramètre</caption>
          <thead><tr><th scope="col">Paramètre</th><th scope="col">Valeur</th><th scope="col">Unité du rapport</th></tr></thead>
          <tbody>
            {parametres.map((p) => (
              <tr key={p.id}>
                <th scope="row"><label htmlFor={`v_${p.id}`}>{p.nom}</label></th>
                <td><input id={`v_${p.id}`} name={`v_${p.id}`} inputMode="decimal" className={lu(`v_${p.id}`)} defaultValue={v(`v_${p.id}`)} autoComplete="off" /></td>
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
    </>
  );
}
