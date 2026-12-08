import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireRelevesCorrigeables } from "@/lib/airtable/releves";
import { dateLongue } from "@/lib/format";
import { EnTete } from "@/components/EnTete";

const NB_PAR_DEFAUT = 40;

export default async function CorrectionsPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "corriger_saisie")) redirect("/");
  const sp = await searchParams;
  const tout = sp.tout === "1";

  let releves;
  try {
    releves = await lireRelevesCorrigeables();
  } catch (e) {
    console.error("[corrections] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Corrections" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  const tries = [...releves].sort((a, b) => b.date.localeCompare(a.date) || b.heure.localeCompare(a.heure));
  const affiches = tout ? tries : tries.slice(0, NB_PAR_DEFAUT);
  const aValider = releves.filter((r) => !r.valide).length;

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Corrections" />
      <main className="tableau">
        <h1 className="titre-page">Corrections de saisie</h1>
        <p className="aide">
          Réservé à l&apos;administratrice. La mesure reste signée de son auteur ; chaque correction est signée, datée,
          motivée et conservée dans l&apos;historique du relevé (ancienne valeur → nouvelle valeur).
          {aValider > 0 ? ` ${aValider} relevé${aValider > 1 ? "s" : ""} non validé${aValider > 1 ? "s" : ""} CDL.` : ""}
        </p>
        <div className="defilement">
          <table className="conformite">
            <caption className="sr">Relevés de terrain, du plus récent au plus ancien</caption>
            <thead>
              <tr><th scope="col">Date</th><th scope="col">Heure</th><th scope="col">État du rejet</th><th scope="col">Auteur</th><th scope="col">Validé CDL</th><th scope="col">Corrigé le</th><th scope="col"><span className="sr">Action</span></th></tr>
            </thead>
            <tbody>
              {affiches.map((r) => (
                <tr key={r.id}>
                  <td>{dateLongue(r.date)}</td>
                  <td>{r.heure || "—"}</td>
                  <td>{r.etat || "—"}</td>
                  <td className="note">{r.auteur || "—"}</td>
                  <td>{r.valide ? "Oui" : "Non"}</td>
                  <td>{r.corrigeLe ? dateLongue(r.corrigeLe) : "—"}</td>
                  <td><Link href={`/corrections/${r.id}`} aria-label={`Corriger le relevé du ${dateLongue(r.date)} ${r.heure}`}>Corriger</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!tout && tries.length > NB_PAR_DEFAUT && (
          <p><Link href="?tout=1">Afficher les {tries.length} relevés</Link></p>
        )}
        {affiches.length === 0 && <p>Aucun relevé.</p>}
      </main>
    </>
  );
}
