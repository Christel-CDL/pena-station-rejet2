"use client";

import { useActionState } from "react";
import Link from "next/link";
import { corrigerReleve, type EtatCorrection } from "../actions";
import { ETATS_REJET } from "@/lib/saisie-regles";

const LIGNES_IN_SITU: { libelle: string; unite?: string; entree: string; sortie: string }[] = [
  { libelle: "pH", entree: "phEntree", sortie: "phSortie" },
  { libelle: "Température", unite: "°C", entree: "tempEntree", sortie: "tempSortie" },
  { libelle: "Conductivité", unite: "µS/cm", entree: "condEntree", sortie: "condSortie" },
  { libelle: "Turbidité", unite: "NTU", entree: "turbEntree", sortie: "turbSortie" },
];

export function CorrectionForm({ id, initiales, aujourdhui }: { id: string; initiales: Record<string, string>; aujourdhui: string }) {
  const [etat, action, enCours] = useActionState<EtatCorrection, FormData>(corrigerReleve, { statut: "repos" });
  // Après une correction réussie, la page est relue : les valeurs initiales sont les nouvelles valeurs.
  const valeurs = etat.statut === "erreur" && etat.valeurs ? etat.valeurs : initiales;
  const v = (cle: string) => valeurs[cle] ?? "";
  const erreur = (cle: string) => etat.erreurs?.find((e) => e.champ === cle)?.message;
  const attributs = (cle: string) => ({
    name: cle,
    id: cle,
    defaultValue: v(cle),
    "aria-invalid": erreur(cle) ? true : undefined,
    "aria-describedby": erreur(cle) ? `${cle}-erreur` : undefined,
  });
  const message = (cle: string) => (erreur(cle) ? <span id={`${cle}-erreur`} className="message-erreur">{erreur(cle)}</span> : null);

  return (
    <>
      {etat.statut === "ok" && (
        <div className="confirmation" role="status" aria-live="polite">
          <p className="message-ok"><strong>{etat.message}</strong></p>
          {etat.avertissements?.map((a) => <p key={a} className="alerte">{a}</p>)}
          <p><Link href="/corrections">Retour à la liste des relevés</Link></p>
        </div>
      )}
      <form key={`${etat.envoi ?? 0}-${JSON.stringify(initiales)}`} action={action} className="formulaire saisie" noValidate>
        <input type="hidden" name="id" value={id} />
        {etat.statut === "erreur" && (
          <div role="alert" className="alerte">
            <p><strong>{etat.message}</strong></p>
            {etat.erreurs && etat.erreurs.length > 0 && (
              <ul>{etat.erreurs.map((e) => <li key={e.champ + e.message}><a href={`#${e.champ}`}>{e.message}</a></li>)}</ul>
            )}
          </div>
        )}

        <section aria-labelledby="t-quand" className="saisie-bloc">
          <h2 id="t-quand">Date et état</h2>
          <div className="deux-colonnes">
            <label htmlFor="date">
              Date
              <input type="date" {...attributs("date")} max={aujourdhui} required />
              {message("date")}
            </label>
            <label htmlFor="heure">
              Heure
              <input type="time" {...attributs("heure")} required />
              {message("heure")}
            </label>
          </div>
          <label htmlFor="etat">
            État du rejet
            <select {...attributs("etat")}>
              {!ETATS_REJET.includes(v("etat") as (typeof ETATS_REJET)[number]) && <option value="">(non renseigné)</option>}
              {ETATS_REJET.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
            {message("etat")}
          </label>
        </section>

        <section aria-labelledby="t-insitu" className="saisie-bloc">
          <h2 id="t-insitu">Mesures in situ</h2>
          <div className="grille-mesures" role="group" aria-labelledby="t-insitu">
            <span aria-hidden="true" />
            <span className="entete-col" aria-hidden="true">Entrée</span>
            <span className="entete-col" aria-hidden="true">Sortie</span>
            {LIGNES_IN_SITU.map((l) => (
              <div key={l.libelle} className="ligne-mesure">
                <span className="nom-mesure">{l.libelle}{l.unite ? ` (${l.unite})` : ""}</span>
                <input type="text" inputMode="decimal" autoComplete="off" {...attributs(l.entree)} aria-label={`${l.libelle} entrée`} />
                <input type="text" inputMode="decimal" autoComplete="off" {...attributs(l.sortie)} aria-label={`${l.libelle} sortie`} />
              </div>
            ))}
          </div>
          {LIGNES_IN_SITU.flatMap((l) => [l.entree, l.sortie]).filter((c) => erreur(c)).map((c) => <span key={c}>{message(c)}</span>)}
          <p className="aide">Laisser une case vide efface la valeur (elle n&apos;est jamais remplacée par 0).</p>
        </section>

        <section aria-labelledby="t-exploit" className="saisie-bloc">
          <h2 id="t-exploit">Exploitation</h2>
          <label htmlFor="index">
            Index compteur (m³)
            <input type="text" inputMode="decimal" autoComplete="off" {...attributs("index")} />
            {message("index")}
          </label>
          <div className="deux-colonnes">
            <label htmlFor="debit">
              Débit (m³/h)
              <input type="text" inputMode="decimal" autoComplete="off" {...attributs("debit")} />
              {message("debit")}
            </label>
            <label htmlFor="hauteur">
              Hauteur d&apos;eau dans le bassin (cm)
              <input type="text" inputMode="decimal" autoComplete="off" {...attributs("hauteur")} />
              {message("hauteur")}
            </label>
          </div>
          <div className="deux-colonnes">
            <label htmlFor="bouesDecanteur">
              Boues décanteur lamellaire (cm)
              <input type="text" inputMode="decimal" autoComplete="off" {...attributs("bouesDecanteur")} />
              {message("bouesDecanteur")}
            </label>
            <label htmlFor="hcSeparateur">
              Hydrocarbures séparateur (cm)
              <input type="text" inputMode="decimal" autoComplete="off" {...attributs("hcSeparateur")} />
              {message("hcSeparateur")}
            </label>
          </div>
          <label className="choix-option case">
            <input type="checkbox" name="echantillons" defaultChecked={v("echantillons") === "on"} /> Échantillons envoyés au labo
          </label>
          <label htmlFor="refEchantillons">
            Référence des échantillons
            <input type="text" {...attributs("refEchantillons")} maxLength={200} autoComplete="off" />
          </label>
          <label htmlFor="observations">
            Observations
            <textarea {...attributs("observations")} rows={3} maxLength={2000} />
          </label>
          <label className="choix-option case">
            <input type="checkbox" name="valide" defaultChecked={v("valide") === "on"} /> Relevé validé CDL
          </label>
        </section>

        <section aria-labelledby="t-motif" className="saisie-bloc">
          <h2 id="t-motif">Motif de la correction</h2>
          <label htmlFor="motif">
            Motif (obligatoire, conservé dans l&apos;historique)
            <textarea {...attributs("motif")} rows={2} maxLength={500} required />
            {message("motif")}
          </label>
        </section>

        <button type="submit" className="bouton bouton-large" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer la correction"}</button>
      </form>
    </>
  );
}
