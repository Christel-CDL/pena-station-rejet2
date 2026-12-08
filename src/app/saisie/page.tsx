import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lirePassages } from "@/lib/airtable/passages";
import { lireIndexReleves } from "@/lib/airtable/releves";
import { libellePassage, maintenantParis } from "@/lib/passages-regles";
import { RETARD_MAX_JOURS, decalerJours, heureParis, indexPrecedent, passagesOuverts } from "@/lib/saisie-regles";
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
        <main className="tableau"><p className="alerte">La saisie terrain est réservée au prestataire (SOLREM) et à l&apos;administratrice.</p></main>
      </>
    );
  }

  const maintenant = maintenantParis();
  let passages, releves;
  try {
    [passages, releves] = await Promise.all([lirePassages(), lireIndexReleves()]);
  } catch (e) {
    console.error("[saisie] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Saisie terrain" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const ouverts = passagesOuverts(passages, maintenant.date, utilisateur.id, can(utilisateur.role, "corriger_saisie"));
  const duJour = ouverts.find((p) => p.date === maintenant.date);
  const options = ouverts.map((p) => ({
    id: p.id,
    libelle: `${p.date === maintenant.date ? "Aujourd'hui" : dateCourte(p.date)} · ${p.creneau ? p.creneau.toLowerCase() : "créneau non précisé"} · ${p.motif || "motif non précisé"}`,
  }));
  const dernier = indexPrecedent(releves, maintenant.date);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Saisie terrain" />
      <main className="tableau saisie-page">
        <h1 className="titre-page">Nouveau passage</h1>
        {duJour ? (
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
          passageParDefaut={duJour?.id ?? ouverts[0]?.id ?? "imprevu"}
          aujourdhui={maintenant.date}
          heure={heureParis()}
          dateMin={decalerJours(maintenant.date, -RETARD_MAX_JOURS)}
          dernierIndex={dernier ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(dernier.index)} m³ le ${dateCourte(dernier.date)}` : null}
        />
        <p className="aide">
          Chaque saisie est enregistrée à votre nom et horodatée. Une saisie enregistrée ne peut être corrigée que par l&apos;administratrice.
        </p>
      </main>
    </>
  );
}
