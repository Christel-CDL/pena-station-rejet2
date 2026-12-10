import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { maintenantParis } from "@/lib/passages-regles";
import { rang } from "@/lib/vue-ensemble";
import { uniteParDefaut } from "@/lib/depot-rapport";
import { EnTete } from "@/components/EnTete";
import { DepotForm, type ParametreDepot } from "./DepotForm";

export default async function DeposerPage() {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  // Prestataire, pilotage et administratrice (deposer_rapport), revérifié dans l'action.
  if (!can(utilisateur.role, "deposer_rapport")) redirect("/");

  let parametres: ParametreDepot[];
  try {
    const d = await lireMesures();
    parametres = [...d.parametres]
      .sort((a, b) => rang(a.nom) - rang(b.nom) || a.nom.localeCompare(b.nom))
      .map((p) => ({ id: p.id, nom: p.nom, unite: p.unite, uniteDefaut: uniteParDefaut(p) }));
  } catch (e) {
    console.error("[depot] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Déposer un rapport" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Déposer un rapport" />
      <main className="tableau">
        <h1 className="titre-page">Déposer un rapport d&apos;analyse</h1>
        <p className="explication">
          Choisissez le rapport PDF du laboratoire : les rapports Eurofins et LPL sont lus automatiquement et le formulaire se remplit (un dépôt par échantillon).
          Vérifiez chaque valeur sur le PDF, complétez si besoin, puis déposez. Un rapport déjà enregistré (même n° de dossier au même point, ou même date,
          point et laboratoire) est refusé. L&apos;administratrice et le pilotage sont prévenus par e-mail ; l&apos;administratrice contrôle les valeurs sur le PDF avant validation.
        </p>
        <DepotForm parametres={parametres} aujourdhui={maintenantParis().date} />
      </main>
    </>
  );
}
