"use client";

import { useActionState } from "react";
import { ajouterCompte, changerCompte, type EtatCompte } from "./actions";
import { LIBELLES_ROLE, ORGANISATIONS_PROPOSEES, ROLES_ATTRIBUABLES, STATUTS_COMPTE } from "@/lib/comptes";

/** Formulaire d'ajout (mode « ajout ») ou de modification d'un compte. Contrôles refaits côté serveur. */
export function CompteForm({ mode, id, initiales, aujourdhui }: { mode: "ajout" | "modification"; id?: string; initiales: Record<string, string>; aujourdhui: string }) {
  const [etat, action, enCours] = useActionState<EtatCompte, FormData>(mode === "ajout" ? ajouterCompte : changerCompte, { statut: "repos" });
  const valeurs = etat.statut === "erreur" && etat.valeurs ? etat.valeurs : mode === "ajout" && etat.statut === "ok" ? {} : initiales;
  const v = (k: string, d = "") => valeurs[k] ?? d;
  const erreur = (k: string) => etat.erreurs?.find((e) => e.champ === k)?.message;
  const attr = (k: string) => ({ id: `${mode}-${k}`, name: k, "aria-invalid": erreur(k) ? true : undefined, "aria-describedby": erreur(k) ? `${mode}-${k}-erreur` : undefined });
  const msg = (k: string) => (erreur(k) ? <span id={`${mode}-${k}-erreur`} className="message-erreur">{erreur(k)}</span> : null);
  return (
    <form action={action} className="formulaire" key={`${etat.envoi ?? 0}`} noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {etat.statut !== "repos" && (
        <div role={etat.statut === "erreur" ? "alert" : "status"} className={etat.statut === "erreur" ? "alerte" : "confirmation"}>
          <p className={etat.statut === "ok" ? "message-ok" : undefined}><strong>{etat.message}</strong></p>
          {etat.erreurs && etat.erreurs.length > 0 && <ul>{etat.erreurs.map((e) => <li key={e.champ + e.message}>{e.message}</li>)}</ul>}
        </div>
      )}
      <label htmlFor={`${mode}-nom`}>
        Nom
        <input type="text" {...attr("nom")} defaultValue={v("nom")} maxLength={120} autoComplete="off" required />
        {msg("nom")}
      </label>
      {mode === "ajout" ? (
        <label htmlFor={`${mode}-email`}>
          Adresse e-mail (identifiant de connexion)
          <input type="email" {...attr("email")} defaultValue={v("email")} maxLength={200} autoComplete="off" required />
          {msg("email")}
        </label>
      ) : (
        <p className="aide">L&apos;adresse e-mail ne se modifie pas : pour une nouvelle adresse, créez un compte et suspendez celui-ci.</p>
      )}
      <label htmlFor={`${mode}-organisation`}>
        Organisation
        <input type="text" {...attr("organisation")} defaultValue={v("organisation")} list="organisations" maxLength={120} required />
        <datalist id="organisations">{ORGANISATIONS_PROPOSEES.map((o) => <option key={o} value={o} />)}</datalist>
        <span className="aide">Personnel PENA dédié à la surveillance : rôle prestataire, organisation « PENA Métaux ».</span>
        {msg("organisation")}
      </label>
      <div className="deux-colonnes">
        <label htmlFor={`${mode}-role`}>
          Rôle
          <select {...attr("role")} defaultValue={v("role", "prestataire")}>
            {ROLES_ATTRIBUABLES.map((r) => <option key={r} value={r}>{LIBELLES_ROLE[r]}</option>)}
          </select>
          {msg("role")}
        </label>
        <label htmlFor={`${mode}-finAcces`}>
          Fin d&apos;accès (facultatif, incluse)
          <input type="date" {...attr("finAcces")} defaultValue={v("finAcces")} min={aujourdhui} />
          {msg("finAcces")}
        </label>
      </div>
      {mode === "modification" && (
        <label htmlFor={`${mode}-statut`}>
          Statut
          <select {...attr("statut")} defaultValue={v("statut", "Actif")}>
            {STATUTS_COMPTE.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="aide">Un compte suspendu perd l&apos;accès à sa prochaine page ; ses saisies restent signées de son nom.</span>
          {msg("statut")}
        </label>
      )}
      {mode === "ajout" && (
        <label className="choix-option case">
          <input type="checkbox" name="inviter" defaultChecked={v("inviter", "on") === "on"} /> Envoyer l&apos;invitation par e-mail
        </label>
      )}
      <button type="submit" className="bouton" disabled={enCours}>
        {enCours ? "Enregistrement…" : mode === "ajout" ? "Créer le compte" : "Enregistrer la modification"}
      </button>
    </form>
  );
}
