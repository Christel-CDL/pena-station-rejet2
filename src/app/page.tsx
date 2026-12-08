import { redirect } from "next/navigation";
import { getCurrentUser, clearSessionCookie } from "@/lib/auth/session";
import { permissionsDuRole } from "@/lib/auth/roles";

// Phase 0 : écran d'accueil minimal, qui prouve l'authentification et les rôles.
// Les écrans métier arrivent en phase 1.
export default async function Accueil() {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");

  async function deconnexion() {
    "use server";
    await clearSessionCookie();
    redirect("/login");
  }

  return (
    <main>
      <h1 style={{ fontSize: "1.3rem" }}>Station du rejet 2 (ex-BV4a)</h1>
      <p>
        Connecté : {utilisateur.nom} ({utilisateur.role})
      </p>
      <h2 style={{ fontSize: "1rem" }}>Permissions</h2>
      <ul>
        {permissionsDuRole(utilisateur.role).map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p style={{ fontSize: "0.9rem", color: "#3f4540" }}>Les écrans du tableau de bord arrivent en phase 1.</p>
      <form action={deconnexion}>
        <button type="submit" style={{ padding: "0 16px" }}>Se déconnecter</button>
      </form>
    </main>
  );
}
