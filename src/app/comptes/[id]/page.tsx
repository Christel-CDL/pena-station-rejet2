import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireComptes } from "@/lib/airtable/comptes";
import { LIBELLES_ROLE, validite } from "@/lib/comptes";
import { maintenantParis } from "@/lib/passages-regles";
import { EnTete } from "@/components/EnTete";
import { CompteForm } from "../CompteForm";

export default async function ComptePage({ params }: { params: Promise<{ id: string }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "gerer_comptes")) redirect("/");
  const { id } = await params;

  let compte;
  try {
    compte = (await lireComptes()).comptes.find((c) => c.id === id);
  } catch (e) {
    console.error("[comptes] lecture Airtable impossible :", e instanceof Error ? e.name : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Comptes" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  const retour = <p><Link href="/comptes">← Liste des comptes</Link></p>;
  if (!compte) {
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Comptes" />
        <main className="tableau">{retour}<p className="alerte">Compte introuvable.</p></main>
      </>
    );
  }
  const modifiable = compte.role !== "admin" && compte.id !== utilisateur.id;
  const historique = compte.historique.split("\n").map((l) => l.trim()).filter(Boolean);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Comptes" />
      <main className="tableau">
        {retour}
        <h1 className="titre-page">{compte.nom || "Compte sans nom"}</h1>
        <dl className="fiche">
          <dt>Rôle</dt><dd>{LIBELLES_ROLE[compte.role]}</dd>
          <dt>Validité</dt><dd>{validite(compte.finAcces).libelle}</dd>
          <dt>Statut</dt><dd>{compte.actif ? "Actif" : "Suspendu"}</dd>
        </dl>
        {modifiable ? (
          <section className="bloc formulaire-carte" aria-labelledby="t-modif">
            <h2 id="t-modif">Modifier</h2>
            <CompteForm
              mode="modification"
              id={compte.id}
              aujourdhui={maintenantParis().date}
              initiales={{ nom: compte.nom, organisation: compte.organisation, role: compte.role, statut: compte.actif ? "Actif" : "Suspendu", finAcces: compte.finAcces ?? "" }}
            />
          </section>
        ) : (
          <p className="alerte">Un compte administrateur ne se modifie pas depuis l&apos;application (directement dans Airtable).</p>
        )}
        <section aria-labelledby="t-hist">
          <h2 id="t-hist">Historique du compte</h2>
          {historique.length === 0 ? <p>Aucune modification enregistrée par l&apos;application.</p> : <ol className="historique">{historique.map((l, i) => <li key={i}>{l}</li>)}</ol>}
        </section>
      </main>
    </>
  );
}
