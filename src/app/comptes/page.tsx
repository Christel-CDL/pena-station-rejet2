import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can, ROLES } from "@/lib/auth/roles";
import { lireComptes } from "@/lib/airtable/comptes";
import { DROITS_ROLE, LIBELLES_ROLE, trierComptes, validite } from "@/lib/comptes";
import { maintenantParis } from "@/lib/passages-regles";
import { EnTete } from "@/components/EnTete";
import { CompteForm } from "./CompteForm";

export default async function ComptesPage() {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "gerer_comptes")) redirect("/");

  let lu;
  try {
    lu = await lireComptes();
  } catch (e) {
    console.error("[comptes] lecture Airtable impossible :", e instanceof Error ? e.name : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Comptes" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  const comptes = trierComptes(lu.comptes);
  const aujourdhui = maintenantParis().date;

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Comptes" />
      <main className="tableau">
        <h1 className="titre-page">Utilisateurs et droits</h1>

        <section className="bloc" aria-labelledby="t-comptes">
          <h2 id="t-comptes">Comptes</h2>
          <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-comptes">
            <table className="conformite">
              <thead>
                <tr><th scope="col">Nom</th><th scope="col">Organisation</th><th scope="col">Rôle</th><th scope="col">Validité</th><th scope="col">Statut</th><th scope="col"><span className="sr">Action</span></th></tr>
              </thead>
              <tbody>
                {comptes.map((c) => {
                  const val = validite(c.finAcces);
                  const modifiable = c.role !== "admin" && c.id !== utilisateur.id;
                  return (
                    <tr key={c.id}>
                      <td className="note">{c.nom || "(sans nom)"}</td>
                      <td className="note">{c.organisation || "—"}</td>
                      <td>{LIBELLES_ROLE[c.role]}</td>
                      <td>{val.libelle}</td>
                      <td>{!c.actif ? "Suspendu" : val.expire ? "Expiré" : "Actif"}</td>
                      <td>{modifiable ? <Link href={`/comptes/${c.id}`} aria-label={`Modifier le compte de ${c.nom || "ce compte"}`}>Modifier</Link> : <span className="aide">géré dans Airtable</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="carte-note">
            Un accès temporaire se ferme seul à sa date de fin (incluse). Rôle, statut et fin d&apos;accès sont relus à chaque page : une suspension s&apos;applique immédiatement.
            Aucun compte n&apos;est supprimé : toute saisie reste signée du nom de son auteur.
            {lu.incomplets > 0 && ` ${lu.incomplets} enregistrement${lu.incomplets > 1 ? "s" : ""} incomplet${lu.incomplets > 1 ? "s" : ""} dans Airtable (adresse ou rôle manquant) : aucun accès possible, à compléter ou supprimer dans Airtable.`}
          </p>
        </section>

        <section className="bloc formulaire-carte" aria-labelledby="t-ajout">
          <h2 id="t-ajout">Ajouter un utilisateur</h2>
          <CompteForm mode="ajout" initiales={{ inviter: "on" }} aujourdhui={aujourdhui} />
          <p className="carte-note">Pas de numéro de téléphone (RGPD). L&apos;invitation contient seulement le lien de la page de connexion ; la connexion se fait par lien envoyé à l&apos;adresse du compte.</p>
        </section>

        <section className="bloc" aria-labelledby="t-roles">
          <h2 id="t-roles">Ce que voit chaque rôle</h2>
          <dl className="fiche">
            {ROLES.map((r) => (
              <div key={r} style={{ display: "contents" }}>
                <dt>{LIBELLES_ROLE[r]}</dt>
                <dd>{DROITS_ROLE[r]}</dd>
              </div>
            ))}
          </dl>
          <p className="carte-note">Onglet Contrat : administratrice, pilotage PENA et comptes SOLREM ; ni les opérateurs terrain PENA ni les comptes en lecture. Le rôle administrateur ne s&apos;attribue pas depuis l&apos;application.</p>
        </section>
      </main>
    </>
  );
}
