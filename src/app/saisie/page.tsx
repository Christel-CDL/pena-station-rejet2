import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lirePassages } from "@/lib/airtable/passages";
import { lireIndexReleves } from "@/lib/airtable/releves";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { intervenantsPossibles, libellePassage, maintenantParis, organisationCourte } from "@/lib/passages-regles";
import { RETARD_MAX_JOURS, decalerJours, heureParis, indexPrecedent, passagesSaisissables } from "@/lib/saisie-regles";
import { dateCourte } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { SaisieForm } from "./SaisieForm";

export default async function SaisiePage() {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "saisir_passage")) {
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Saisie terrain" />
        <main className="tableau"><p className="alerte">La saisie terrain est réservée au prestataire (SOLREM, personnel PENA de surveillance), au pilotage et à l&apos;administratrice.</p></main>
      </>
    );
  }

  const maintenant = maintenantParis();
  let passages, releves, utilisateurs;
  try {
    [passages, releves, utilisateurs] = await Promise.all([lirePassages(), lireIndexReleves(), listerUtilisateurs()]);
  } catch (e) {
    console.error("[saisie] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Saisie terrain" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  // Pilotage : saisie, pour le compte de l'intervenant (SOLREM ou personnel PENA), des relevés remis sur fiche papier.
  const pourAutrui = utilisateur.role === "pilotage";
  const ouverts = passagesSaisissables(passages, maintenant.date, utilisateur, can(utilisateur.role, "corriger_saisie"));
  const nomDe = (id: string | undefined) => utilisateurs.find((u) => u.id === id)?.nom || "intervenant non précisé";
  const duJour = ouverts.find((p) => p.date === maintenant.date);
  const options = ouverts.map((p) => ({
    id: p.id,
    libelle: `${p.date === maintenant.date ? "Aujourd'hui" : dateCourte(p.date)} · ${p.creneau ? p.creneau.toLowerCase() : "créneau non précisé"} · ${p.motif || "motif non précisé"}${pourAutrui ? ` · ${nomDe(p.intervenantIds[0])}` : ""}`,
  }));
  const intervenants = pourAutrui
    ? intervenantsPossibles(utilisateurs).filter((u) => u.role === "prestataire").map((u) => ({ id: u.id, libelle: `${u.nom || "Compte sans nom"} (${organisationCourte(u.organisation)})` }))
    : null;
  const dernier = indexPrecedent(releves, maintenant.date);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Saisie terrain" />
      <main className="tableau saisie-page">
        <h1 className="titre-page">Nouveau passage</h1>
        {pourAutrui && (
          <p className="carte-info">
            <strong>Saisie d&apos;une fiche de terrain</strong> · vous enregistrez les relevés d&apos;un passage de SOLREM ou du personnel PENA de surveillance.
            Les mesures restent attribuées à la personne qui a fait le passage ; votre compte est tracé comme auteur de la saisie.
          </p>
        )}
        {pourAutrui ? null : duJour ? (
          <p className="carte-info">
            <strong>Passage prévu aujourd&apos;hui</strong> · {libellePassage({ date: duJour.date, creneau: duJour.creneau, motif: duJour.motif })}
          </p>
        ) : (
          <p className="carte-info">
            Aucun passage prévu aujourd&apos;hui à votre nom. Choisissez un passage des {RETARD_MAX_JOURS} derniers jours ou « passage imprévu ».{" "}
            <Link href="/passages">Planning</Link>
          </p>
        )}
        <SaisieForm
          ouverts={options}
          intervenants={intervenants}
          passageParDefaut={duJour?.id ?? ouverts[0]?.id ?? "imprevu"}
          aujourdhui={maintenant.date}
          heure={heureParis()}
          dateMin={decalerJours(maintenant.date, -RETARD_MAX_JOURS)}
          dernierIndex={dernier ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(dernier.index)} m³ le ${dateCourte(dernier.date)}` : null}
        />
        <p className="aide">
          Chaque saisie est enregistrée à votre nom (et, pour une fiche de terrain, au nom de l&apos;intervenant) et horodatée. Une saisie enregistrée ne peut être corrigée que par l&apos;administratrice.
        </p>
      </main>
    </>
  );
}
