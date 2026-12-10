import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { analysesAValider, type AnalyseAValider } from "@/lib/validation";
import { methodeVolume } from "@/lib/volume-compteur";
import { libelleDevenir } from "@/lib/resultats";
import { dateLongue, nombre } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { Legende } from "@/components/Voyant";
import { TableauConformite } from "@/components/TableauConformite";
import { ValidationForm } from "./ValidationForm";

function Analyse({ a }: { a: AnalyseAValider }) {
  const p = a.prelevement;
  const volume = a.volume;
  const titre = `${dateLongue(p.date)} · ${p.point}`;
  const rapport = [p.laboratoire, p.numeroRapport && `n° ${p.numeroRapport}`].filter(Boolean).join(" ") || "rapport sans référence";
  return (
    <section className="bloc" aria-labelledby={`v-${p.id}`}>
      <h2 id={`v-${p.id}`}>{titre}</h2>
      <p className="note">
        {[rapport, p.type && `prélèvement ${p.type.toLowerCase()}`, p.cadre, p.debitM3h !== null && `${nombre(p.debitM3h)} m³/h`].filter(Boolean).join(" · ")}
        {a.sortie && <> · Rejet au milieu : {libelleDevenir(p.devenir)}</>}
      </p>
      {p.observations && <p className="note">Observations : {p.observations}</p>}
      {a.sortie ? (
        <p className="note">Comparaison au référentiel applicable à la date du prélèvement : <strong>{a.referentiel}</strong>.</p>
      ) : p.point.startsWith("Rejet 2 sans traitement") ? (
        <p className="note">Rejet 2 avant la pose du décanteur lamellaire (fin 2025) : eaux non traitées, affichées pour information, sans comparaison aux VLE dans cette file.</p>
      ) : p.point.startsWith("Sortie décanteur") ? (
        <p className="note">Sortie du décanteur (autosurveillance LPL, avant l&apos;unité de finition) : affichée pour information, sans comparaison aux VLE dans cette file.</p>
      ) : (
        <p className="note">Eaux brutes : pas de comparaison aux VLE (elles servent au calcul de l&apos;abattement).</p>
      )}
      {p.rapportPdf ? (
        <p className="note"><a href={p.rapportPdf.url} target="_blank" rel="noopener noreferrer">Ouvrir le rapport PDF ({p.rapportPdf.nom})</a> pour contrôler les valeurs.</p>
      ) : (
        <p className="note">Pas de PDF joint dans l&apos;application : contrôlez sur le rapport d&apos;origine.</p>
      )}
      {(a.depassements.length > 0 || a.alerteHc) && (
        <div role="alert" className="alerte">
          <p><strong>À la validation, l&apos;administratrice et le pilotage seront prévenus par e-mail :</strong></p>
          <ul>
            {a.depassements.map((x) => <li key={x.titre}>{x.titre} – {x.detail}</li>)}
            {a.alerteHc && <li>{a.alerteHc.titre} – {a.alerteHc.detail}</li>}
          </ul>
        </div>
      )}
      {a.lignes.length === 0 ? (
        <p className="vide">Aucun résultat rattaché à ce prélèvement : vérifiez la saisie avant de valider.</p>
      ) : (
        <>
          <TableauConformite date={p.date} referentiel={a.referentiel} lignes={a.lignes} volume={volume} avecFlux={a.sortie} />
          {a.sortie && volume && <p className="note">Volume du jour : {nombre(volume.m3)} m³ ({methodeVolume(volume, p.debitM3h)}).</p>}
        </>
      )}
      <ValidationForm id={p.id} libelle={rapport} />
    </section>
  );
}

export default async function ValidationPage() {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  // Administratrice seule (valider_prelevement), revérifié dans l'action.
  if (!can(utilisateur.role, "valider_prelevement")) redirect("/");

  let analyses: AnalyseAValider[];
  try {
    analyses = analysesAValider(await lireMesures());
  } catch (e) {
    console.error("[validation] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Validation" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Validation" />
      <main className="tableau">
        <h1 className="titre-page">Analyses à valider</h1>
        <p className="explication">
          Une analyse n&apos;entre dans les tableaux de bord et les calculs de conformité qu&apos;après validation, une fois ses valeurs contrôlées sur le rapport du laboratoire.
          À la validation, un dépassement de VLE (concentration ou flux) sur les eaux traitées, ou des hydrocarbures à 70 % de la VLE ou plus,
          déclenchent un e-mail à l&apos;administratrice et au pilotage.
        </p>
        <Legende />
        {analyses.length === 0 ? (
          <p className="vide">Aucune analyse du rejet 2 en attente de validation.</p>
        ) : (
          analyses.map((a) => <Analyse key={a.prelevement.id} a={a} />)
        )}
      </main>
    </>
  );
}
