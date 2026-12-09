"use client";

import { useActionState } from "react";
import { SOUS_TITRE_APP, TITRE_APP } from "@/lib/app";
import { demanderLienConnexion, type EtatLien } from "./actions";

const etatInitial: EtatLien = { status: "idle" };

export function LoginForm() {
  const [etat, action, enCours] = useActionState(demanderLienConnexion, etatInitial);

  return (
    <main style={{ maxWidth: 420, marginTop: 40 }}>
      <div style={{ background: "#fff", border: "1px solid #d6d9d2", borderRadius: 8, padding: 24 }}>
        <h1 style={{ fontSize: "1.2rem", margin: "0 0 4px" }}>{TITRE_APP}</h1>
        <p style={{ margin: "0 0 8px", fontWeight: 600, color: "#3f4540" }}>{SOUS_TITRE_APP}</p>
        <p style={{ margin: "0 0 16px", fontSize: "0.95rem", color: "#3f4540" }}>
          Connexion par lien magique. Saisissez votre adresse e-mail professionnelle.
        </p>
        <form action={action}>
          <label htmlFor="email" style={{ display: "block", fontWeight: 600, marginBottom: 6 }}>
            Adresse e-mail
          </label>
          <input
            id="email"
            type="email"
            name="email"
            required
            autoComplete="email"
            style={{ width: "100%", padding: "8px 10px", border: "1px solid #8a8f88", borderRadius: 6, marginBottom: 16 }}
          />
          <button
            type="submit"
            disabled={enCours}
            style={{ width: "100%", background: "var(--accent)", color: "#fff", border: 0, borderRadius: 6, fontWeight: 600 }}
          >
            {enCours ? "Envoi en cours…" : "Recevoir le lien de connexion"}
          </button>
        </form>
        {etat.status !== "idle" && (
          <p role="status" style={{ marginTop: 16, color: etat.status === "error" ? "#8a2f0b" : "#1f8a4c", fontWeight: 600 }}>
            {etat.message}
          </p>
        )}
        <p style={{ marginTop: 16, marginBottom: 0, fontSize: "0.9rem", color: "#3f4540" }}>
          Accès suspendu, arrivé à échéance ou aucun e-mail reçu (pensez aux courriers indésirables) : rapprochez-vous de l&apos;administratrice de l&apos;application.
        </p>
      </div>
    </main>
  );
}
