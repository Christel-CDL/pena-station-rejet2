import Link from "next/link";
import { SOUS_TITRE_APP, TITRE_APP } from "@/lib/app";
import { redirect } from "next/navigation";
import { clearSessionCookie } from "@/lib/auth/session";
import type { Utilisateur } from "@/lib/airtable/utilisateurs";
import { accesContrat, can } from "@/lib/auth/roles";
import { REFERENTIELS, cleDuReferentiel, type Referentiel } from "@/lib/conformite/regles";

// Onglets de la maquette Main.dc.html. Seuls les écrans livrés sont des liens.
const ONGLETS: { libelle: string; href?: string }[] = [
  { libelle: "Vue d'ensemble", href: "/" },
  { libelle: "Résultats", href: "/resultats" },
  { libelle: "Efficacité", href: "/efficacite" },
  { libelle: "Flux", href: "/flux" },
  { libelle: "Exploitation", href: "/exploitation" },
  { libelle: "Passages", href: "/passages" },
  { libelle: "Météo et débit", href: "/meteo" },
];

async function deconnexion() {
  "use server";
  await clearSessionCookie();
  redirect("/login");
}

export function EnTete({
  utilisateur,
  actif,
  referentiel,
  parametresUrl = {},
}: {
  utilisateur: Utilisateur;
  actif: string;
  referentiel?: Referentiel;
  parametresUrl?: Record<string, string>;
}) {
  // Onglet de saisie visible seulement pour qui peut saisir ; le droit est revérifié dans la page et l'action.
  const onglets = [
    ...ONGLETS,
    ...(accesContrat(utilisateur, "consulter_contrat") ? [{ libelle: "Contrat", href: "/contrat" }] : []),
    ...(can(utilisateur.role, "saisir_passage") ? [{ libelle: "Saisie terrain", href: "/saisie" }] : []),
    ...(can(utilisateur.role, "deposer_rapport") ? [{ libelle: "Déposer un rapport", href: "/deposer" }] : []),
    ...(can(utilisateur.role, "valider_prelevement") ? [{ libelle: "Validation", href: "/validation" }] : []),
    ...(can(utilisateur.role, "corriger_saisie") ? [{ libelle: "Corrections", href: "/corrections" }] : []),
    ...(can(utilisateur.role, "exporter_bilan") ? [{ libelle: "Bilan mensuel", href: "/bilan" }] : []),
    ...(can(utilisateur.role, "gerer_comptes") ? [{ libelle: "Comptes", href: "/comptes" }] : []),
  ];
  const lien = (r: Referentiel) => `?${new URLSearchParams({ ...parametresUrl, ref: cleDuReferentiel(r) })}`;
  return (
    <header className="entete">
      <div className="entete-haut">
        <div>
          <p className="entete-titre">{TITRE_APP}</p>
          <p className="entete-sous">{SOUS_TITRE_APP}</p>
        </div>
        <div className="entete-compte">
          <span>{utilisateur.nom} · {utilisateur.role}</span>
          <form action={deconnexion}>
            <button type="submit" className="bouton-clair">Se déconnecter</button>
          </form>
        </div>
      </div>
      {referentiel && (
        <nav aria-label="Référentiel de comparaison" className="referentiels">
          <span>Comparer à :</span>
          {REFERENTIELS.map((r) => (
            <Link key={r} href={lien(r)} aria-current={r === referentiel ? "true" : undefined} className="pastille">
              {r === "Proposition Antea vA" ? "Proposition Antea vA (non validée)" : r}
            </Link>
          ))}
        </nav>
      )}
      <nav aria-label="Écrans" className="onglets">
        {onglets.map((o) =>
          o.href ? (
            <Link key={o.libelle} href={o.href} aria-current={o.libelle === actif ? "page" : undefined}>{o.libelle}</Link>
          ) : (
            <span key={o.libelle} className="onglet-futur" title="Écran à venir (phase 1)">{o.libelle}</span>
          ),
        )}
      </nav>
    </header>
  );
}
