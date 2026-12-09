import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireRelevesCorrigeables } from "@/lib/airtable/releves";
import { dateLongue } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { SuppressionForm } from "./SuppressionForm";

export default async function SuppressionPage({ params }: { params: Promise<{ id: string }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "corriger_saisie")) redirect("/");
  const { id } = await params;

  let releve;
  try {
    releve = (await lireRelevesCorrigeables()).find((r) => r.id === id);
  } catch (e) {
    console.error("[corrections] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Corrections" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  if (!releve) {
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Corrections" />
        <main className="tableau"><p className="alerte">Relevé introuvable : il a peut-être déjà été supprimé.</p><p><Link href="/corrections">Retour à la liste des relevés</Link></p></main>
      </>
    );
  }
  const nombre = (x: number | null, unite = "") => (x === null ? "—" : `${x.toLocaleString("fr-FR")}${unite}`);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Corrections" />
      <main className="tableau">
        <p><Link href="/corrections">← Liste des relevés</Link></p>
        <h1 className="titre-page">Supprimer le relevé du {dateLongue(releve.date)}{releve.heure ? ` à ${releve.heure}` : ""}</h1>
        <dl className="fiche">
          <dt>Auteur de la mesure</dt><dd>{releve.auteur || "—"}</dd>
          <dt>Organisme</dt><dd>{releve.organisme || "—"}</dd>
          <dt>État du rejet</dt><dd>{releve.etat || "—"}</dd>
          <dt>pH entrée / sortie</dt><dd>{nombre(releve.phEntree)} / {nombre(releve.phSortie)}</dd>
          <dt>Index compteur</dt><dd>{nombre(releve.index, " m³")}</dd>
          <dt>Débit</dt><dd>{nombre(releve.debit, " m³/h")}</dd>
          <dt>Validé CDL</dt><dd>{releve.valide ? "Oui" : "Non"}</dd>
        </dl>
        <p className="aide">
          Le relevé disparaît de tous les écrans et n&apos;entre plus dans aucun calcul (conformité, flux, volumes, efficacité).
          Il reste conservé dans Airtable, daté et motivé, pour la traçabilité : la suppression peut être annulée dans Airtable
          en vidant le champ « Supprimé le ».
        </p>
        {releve.valide && <p className="alerte">Ce relevé est validé CDL : vérifiez qu&apos;il ne sert pas de pièce justificative avant de le supprimer.</p>}
        {releve.passageIds.length > 0 && <p className="alerte">Ce relevé est rattaché à un passage « Réalisé » : le passage reste tel quel dans le planning.</p>}
        <SuppressionForm id={releve.id} />
      </main>
    </>
  );
}
