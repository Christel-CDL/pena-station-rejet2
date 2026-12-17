"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { enregistrerPassage, type EtatSaisie } from "./actions";
import { MOTIFS } from "@/lib/passages-regles";
import { ACTIONS_PASSAGE, COMPTE_RENDU_MAX, ETATS_REJET, alertesTerrain, lireNombre } from "@/lib/saisie-regles";
import { ChoixVoyants } from "@/components/ChoixVoyants";

type Option = { id: string; libelle: string };

const LIGNES_IN_SITU: { libelle: string; unite?: string; entree: string; sortie: string }[] = [
  { libelle: "pH", entree: "phEntree", sortie: "phSortie" },
  { libelle: "Température", unite: "°C", entree: "tempEntree", sortie: "tempSortie" },
  { libelle: "Conductivité", unite: "µS/cm", entree: "condEntree", sortie: "condSortie" },
  { libelle: "Turbidité", unite: "NTU", entree: "turbEntree", sortie: "turbSortie" },
];

export function SaisieForm({
  ouverts,
  intervenants,
  passageParDefaut,
  aujourdhui,
  heure,
  dateMin,
  dernierIndex,
}: {
  ouverts: Option[];
  intervenants: Option[] | null;
  passageParDefaut: string;
  aujourdhui: string;
  heure: string;
  dateMin: string;
  dernierIndex: string | null;
}) {
  const [etat, action, enCours] = useActionState<EtatSaisie, FormData>(enregistrerPassage, { statut: "repos" });
  return (
    <>
      {etat.statut === "ok" && (
        <div className="confirmation" role="status" aria-live="polite">
          <p className="message-ok"><strong>{etat.message}</strong></p>
          {etat.alertes?.map((a) => <p key={a} className="alerte">{a}</p>)}
          {etat.journal?.map((j) => <p key={j}>{j}</p>)}
          <p><Link href="/passages">Voir le planning des passages</Link></p>
        </div>
      )}
      {/* Clé renouvelée à chaque réponse : le formulaire reprend les valeurs renvoyées (erreur) ou se vide (réussite). */}
      <Champs
        key={etat.envoi ?? 0}
        etat={etat}
        action={action}
        enCours={enCours}
        ouverts={ouverts}
        intervenants={intervenants}
        passageParDefaut={passageParDefaut}
        aujourdhui={aujourdhui}
        heure={heure}
        dateMin={dateMin}
        dernierIndex={dernierIndex}
      />
    </>
  );
}

function Champs({
  etat,
  action,
  enCours,
  ouverts,
  intervenants,
  passageParDefaut,
  aujourdhui,
  heure,
  dateMin,
  dernierIndex,
}: {
  etat: EtatSaisie;
  action: (f: FormData) => void;
  enCours: boolean;
  ouverts: Option[];
  intervenants: Option[] | null;
  passageParDefaut: string;
  aujourdhui: string;
  heure: string;
  dateMin: string;
  dernierIndex: string | null;
}) {
  const v = (cle: string, defaut = "") => etat.valeurs?.[cle] ?? defaut;
  const erreur = (cle: string) => etat.erreurs?.find((e) => e.champ === cle)?.message;
  const [passage, setPassage] = useState(v("passage", passageParDefaut));
  const [etatRejet, setEtatRejet] = useState(v("etat"));
  const [phSortie, setPhSortie] = useState(v("phSortie"));
  const alertes = alertesTerrain(lireNombre(phSortie), etatRejet);

  const attributs = (cle: string) => ({
    name: cle,
    id: cle,
    defaultValue: v(cle),
    "aria-invalid": erreur(cle) ? true : undefined,
    "aria-describedby": erreur(cle) ? `${cle}-erreur` : undefined,
  });
  const message = (cle: string) => (erreur(cle) ? <span id={`${cle}-erreur`} className="message-erreur">{erreur(cle)}</span> : null);

  return (
    <form action={action} className="formulaire saisie" noValidate>
      {etat.statut === "erreur" && (
        <div role="alert" className="alerte">
          <p><strong>{etat.message}</strong></p>
          {etat.erreurs && etat.erreurs.length > 0 && (
            <ul>{etat.erreurs.map((e) => <li key={e.champ + e.message}><a href={`#${e.champ}`}>{e.message}</a></li>)}</ul>
          )}
        </div>
      )}

      <section aria-labelledby="t-passage" className="saisie-bloc">
        <h2 id="t-passage">Passage</h2>
        <label htmlFor="passage">
          Passage concerné
          <select id="passage" name="passage" value={passage} onChange={(e) => setPassage(e.target.value)} aria-invalid={erreur("passage") ? true : undefined}>
            {ouverts.map((o) => <option key={o.id} value={o.id}>{o.libelle}</option>)}
            <option value="imprevu">Passage imprévu (non planifié)</option>
          </select>
          {message("passage")}
        </label>
        {passage === "imprevu" ? (
          <>
            <label htmlFor="motif">
              Motif du passage imprévu
              <select {...attributs("motif")} defaultValue={v("motif", MOTIFS[0])}>
                {MOTIFS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              {message("motif")}
            </label>
            {intervenants && (
              <label htmlFor="intervenant">
                Passage fait par
                <select {...attributs("intervenant")} defaultValue={v("intervenant", intervenants[0]?.id ?? "")}>
                  {intervenants.length === 0 && <option value="">Aucun compte du personnel PENA</option>}
                  {intervenants.map((i) => <option key={i.id} value={i.id}>{i.libelle}</option>)}
                </select>
                {message("intervenant")}
              </label>
            )}
          </>
        ) : (
          <p className="aide">En enregistrant, ce passage passe en « Réalisé ».</p>
        )}
        <div className="deux-colonnes">
          <label htmlFor="date">
            Date
            <input type="date" {...attributs("date")} defaultValue={v("date", aujourdhui)} min={dateMin} max={aujourdhui} required />
            {message("date")}
          </label>
          <label htmlFor="heure">
            Heure
            <input type="time" {...attributs("heure")} defaultValue={v("heure", heure)} required />
            {message("heure")}
          </label>
        </div>
      </section>

      <fieldset className="saisie-bloc" aria-invalid={erreur("etat") ? true : undefined}>
        <legend><h2>État du rejet</h2></legend>
        <div className="choix">
          {ETATS_REJET.map((e) => (
            <label key={e} className="choix-option">
              <input type="radio" name="etat" value={e} checked={etatRejet === e} onChange={() => setEtatRejet(e)} required /> {e}
            </label>
          ))}
        </div>
        {message("etat")}
      </fieldset>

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
              {l.sortie === "phSortie" ? (
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  {...attributs(l.sortie)}
                  aria-label={`${l.libelle} sortie`}
                  onChange={(e) => setPhSortie(e.target.value)}
                />
              ) : (
                <input type="text" inputMode="decimal" autoComplete="off" {...attributs(l.sortie)} aria-label={`${l.libelle} sortie`} />
              )}
            </div>
          ))}
        </div>
        {LIGNES_IN_SITU.flatMap((l) => [l.entree, l.sortie]).filter((c) => erreur(c)).map((c) => <span key={c}>{message(c)}</span>)}
        <p className="aide">Contrôle : pH sortie hors 5,5 – 8,5 → passer en recirculation.</p>
        {alertes.map((a) => <p key={a} className="alerte" role="alert">{a}</p>)}
      </section>

      <section aria-labelledby="t-exploit" className="saisie-bloc">
        <h2 id="t-exploit">Exploitation</h2>
        <label htmlFor="index">
          Index compteur (m³)
          <input type="text" inputMode="decimal" autoComplete="off" {...attributs("index")} />
          <span className="aide">{dernierIndex ? `Doit être au moins égal au dernier relevé (${dernierIndex}).` : "Doit être supérieur au relevé précédent."}</span>
          {message("index")}
        </label>
        <div className="deux-colonnes">
          <label htmlFor="debit">
            Débit instantané (m³/h)
            <input type="text" inputMode="decimal" autoComplete="off" {...attributs("debit")} />
            <span className="aide">Lu au moment du passage. La pompe peut être arrêtée entre deux visites.</span>
            {message("debit")}
          </label>
          <label htmlFor="hauteur">
            Hauteur d&apos;eau dans le bassin (cm)
            <input type="text" inputMode="decimal" autoComplete="off" {...attributs("hauteur")} />
            {message("hauteur")}
          </label>
        </div>
        <label className="choix-option case">
          <input type="checkbox" name="echantillons" defaultChecked={v("echantillons") === "on"} /> Échantillons envoyés au labo
        </label>
        <label htmlFor="refEchantillons">
          Référence des échantillons (facultatif)
          <input type="text" {...attributs("refEchantillons")} maxLength={200} autoComplete="off" />
        </label>
        <label className="choix-option case">
          <input type="checkbox" name="panne" defaultChecked={v("panne") === "on"} /> Panne ou anomalie d&apos;équipement (à décrire en observation)
        </label>
        <label htmlFor="observations">
          Observations (curage, panne, couleur de l&apos;eau…)
          <textarea {...attributs("observations")} rows={3} maxLength={2000} />
          {message("observations")}
        </label>
      </section>

      <section aria-labelledby="t-decanteur" className="saisie-bloc">
        <h2 id="t-decanteur">Décanteur lamellaire : voyants d&apos;alarme</h2>
        <p className="aide">Lire le coffret d&apos;alarme à chaque passage. Vert : pas d&apos;alarme. Rouge : niveau haut atteint, entretien à faire.</p>
        <ChoixVoyants valeur={(c) => v(c)} erreur={erreur} />
        <p className="aide">Voyant rouge : une demande d&apos;entretien au vidangeur est inscrite au journal et l&apos;administratrice et le pilotage sont prévenus.</p>
      </section>

      <section aria-labelledby="t-pluie" className="saisie-bloc">
        <h2 id="t-pluie">Pluviomètre</h2>
        <label htmlFor="pluie">
          Pluie lue au pluviomètre du site (mm)
          <input type="text" inputMode="decimal" autoComplete="off" {...attributs("pluie")} />
          <span className="aide">Pluviomètre manuel gradué. Laisser vide s&apos;il n&apos;a pas été lu.</span>
          {message("pluie")}
        </label>
      </section>

      <section aria-labelledby="t-compte-rendu" className="saisie-bloc">
        <h2 id="t-compte-rendu">Compte rendu du passage</h2>
        <fieldset className="choix">
          <legend>Ce que j&apos;ai fait</legend>
          {ACTIONS_PASSAGE.map((a) => (
            <label key={a} className="choix-option case">
              <input type="checkbox" name="actions" value={a} defaultChecked={v("actions").split("|").includes(a)} /> {a}
            </label>
          ))}
        </fieldset>
        <label htmlFor="compteRendu">
          Ce que j&apos;ai fait et constaté (obligatoire)
          <textarea {...attributs("compteRendu")} rows={4} maxLength={COMPTE_RENDU_MAX} required placeholder="Exemple : bassin bas, pompe laissée à l'arrêt ; pas de rejet, donc pas de prélèvement." />
          <span className="aide">Repris au journal d&apos;exploitation avec les valeurs relevées. Pas de nom de personne.</span>
          {message("compteRendu")}
        </label>
      </section>

      <button type="submit" className="bouton bouton-large" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer le passage"}</button>
      <p className="aide">Chaque passage est inscrit au journal d&apos;exploitation avec son compte rendu. Une recirculation (début) ou une panne signalée y est aussi ajoutée.</p>
      <p><Link href="/passages">Voir le planning des passages</Link></p>
    </form>
  );
}
