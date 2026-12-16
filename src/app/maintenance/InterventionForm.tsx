"use client";

import { useActionState, useEffect, useRef } from "react";
import { ajouterIntervention, type EtatIntervention } from "./actions";
import { NATURES, ORGANISMES, RESULTATS } from "@/lib/maintenance";

export type ChoixEquipement = { id: string; libelle: string };

/** Formulaire d'ajout d'une intervention (pensé pour le téléphone). Date passée admise, date future refusée. */
export function InterventionForm({
  aujourdhui,
  equipements,
  equipementParDefaut,
  organisme,
  operateur,
  onEnregistre,
}: {
  aujourdhui: string;
  equipements: ChoixEquipement[];
  equipementParDefaut: string;
  organisme: string;
  operateur: string;
  onEnregistre?: (message: string) => void;
}) {
  const [etat, action, enCours] = useActionState<EtatIntervention, FormData>(ajouterIntervention, { statut: "repos" });
  const traite = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (etat.statut !== "ok" || traite.current === etat.envoi) return;
    traite.current = etat.envoi;
    onEnregistre?.(etat.message ?? "Intervention ajoutée au carnet.");
  }, [etat, onEnregistre]);
  return (
    <form action={action} className="formulaire" key={etat.statut === "ok" ? etat.envoi : "formulaire"}>
      <div className="deux-colonnes">
        <label>
          Date
          <input type="date" name="date" required max={aujourdhui} defaultValue={aujourdhui} />
        </label>
        <label>
          Heure (facultatif)
          <input type="time" name="heure" />
        </label>
      </div>
      <label>
        Équipement
        <select name="equipement" required defaultValue={equipementParDefaut}>
          <option value="" disabled>Choisir…</option>
          {equipements.map((e) => <option key={e.id} value={e.id}>{e.libelle}</option>)}
        </select>
      </label>
      <div className="deux-colonnes">
        <label>
          Nature de l&apos;intervention
          <select name="nature" required defaultValue="">
            <option value="" disabled>Choisir…</option>
            {NATURES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>
          Résultat
          <select name="resultat" required defaultValue="">
            <option value="" disabled>Choisir…</option>
            {RESULTATS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
      </div>
      <label>
        Valeurs de contrôle (facultatif)
        <input type="text" name="valeurs" maxLength={200} placeholder="Ex. tampons pH 7 et 10 ; étalon 1 413 µS/cm ; durée 15 min" />
      </label>
      <label>
        Observations et résultats
        <textarea name="observations" rows={3} maxLength={4000} placeholder="Obligatoire si le résultat est non conforme" />
      </label>
      <div className="deux-colonnes">
        <label>
          Organisme intervenant
          <select name="organisme" required defaultValue={organisme}>
            <option value="" disabled>Choisir…</option>
            {ORGANISMES.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label>
          Opérateur (nom)
          <input type="text" name="operateur" required maxLength={100} defaultValue={operateur} autoComplete="name" />
        </label>
      </div>
      <label>
        Pièces jointes (facultatif : photo, certificat d&apos;étalonnage, rapport ; PDF, JPEG ou PNG, 5 Mo et 3 fichiers au plus)
        <input type="file" name="pieces" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" />
      </label>
      <p className="carte-note">Les photos ne doivent pas montrer de personnes. Le nom de l&apos;opérateur n&apos;est pas visible des comptes en lecture.</p>
      <button type="submit" className="bouton" disabled={enCours}>{enCours ? "Enregistrement…" : "Ajouter au carnet"}</button>
      <p role="status" aria-live="polite" className={etat.statut === "erreur" ? "message-erreur" : "message-ok"}>
        {etat.statut !== "repos" ? etat.message : ""}
      </p>
    </form>
  );
}
