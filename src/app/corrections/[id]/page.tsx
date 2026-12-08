import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireRelevesCorrigeables } from "@/lib/airtable/releves";
import { valeursFormulaire } from "@/lib/correction-saisie";
import { maintenantParis } from "@/lib/passages-regles";
import { dateLongue } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { CorrectionForm } from "./CorrectionForm";

export default async function CorrectionPage({ params }: { params: Promise<{ id: string }> }) {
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
        <main className="tableau"><p className="alerte">Relevé introuvable.</p><p><Link href="/corrections">Retour à la liste des relevés</Link></p></main>
      </>
    );
  }
  const historique = releve.historique.split("\n").map((l) => l.trim()).filter(Boolean);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Corrections" />
      <main className="tableau">
        <p><Link href="/corrections">← Liste des relevés</Link></p>
        <h1 className="titre-page">Corriger le relevé du {dateLongue(releve.date)}{releve.heure ? ` à ${releve.heure}` : ""}</h1>
        <dl className="fiche">
          <dt>Auteur de la mesure</dt><dd>{releve.auteur || "—"}</dd>
          <dt>Organisme</dt><dd>{releve.organisme || "—"}</dd>
          <dt>Origine</dt><dd>{releve.origine || "—"}</dd>
        </dl>
        <p className="aide">L&apos;auteur, l&apos;organisme et l&apos;origine ne se corrigent pas : la mesure reste signée de qui l&apos;a faite.</p>

        <section aria-labelledby="t-historique">
          <h2 id="t-historique">Historique des corrections</h2>
          {historique.length === 0 ? <p>Aucune correction à ce jour.</p> : <ol className="historique">{historique.map((l, i) => <li key={i}>{l}</li>)}</ol>}
        </section>

        <CorrectionForm id={releve.id} initiales={valeursFormulaire(releve)} aujourdhui={maintenantParis().date} />
      </main>
    </>
  );
}
