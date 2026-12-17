import Link from "next/link";
import { SOUS_TITRE_APP, TITRE_APP } from "@/lib/app";
import { redirect } from "next/navigation";
import { clearSessionCookie } from "@/lib/auth/session";
import type { Utilisateur } from "@/lib/airtable/utilisateurs";
import { accesContrat, can } from "@/lib/auth/roles";
import { lirePrelevements } from "@/lib/airtable/mesures";
import { nombreAValider } from "@/lib/validation";
import { lireOrganes } from "@/lib/airtable/maintenance";
import { carnetOuvert } from "@/lib/maintenance";
import { REFERENTIELS, cleDuReferentiel, type Referentiel } from "@/lib/conformite/regles";

// Onglets de la maquette Main.dc.html. Seuls les écrans livrés sont des liens.
const ONGLETS: { libelle: string; href: string }[] = [
  { libelle: "Vue d'ensemble", href: "/" },
  { libelle: "Météo et débit", href: "/meteo" }, // avancé derrière Vue d'ensemble (demande du 17/12/2026)
  { libelle: "Résultats", href: "/resultats" },
  { libelle: "Efficacité", href: "/efficacite" },
  { libelle: "Flux", href: "/flux" },
  { libelle: "Exploitation", href: "/exploitation" },
  { libelle: "Passages", href: "/passages" },
];

async function deconnexion() {
  "use server";
  await clearSessionCookie();
  redirect("/login");
}

/** Nombre d'analyses à valider, ou null si Airtable ne répond pas (pas de pastille plutôt qu'un écran en erreur). */
async function compterAValider(): Promise<number | null> {
  try {
    return nombreAValider(await lirePrelevements());
  } catch (e) {
    console.error("[en-tête] comptage des analyses à valider impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return null;
  }
}

/**
 * Onglet Maintenance : affiché seulement quand la liste des équipements a été saisie d'après le PID de SOLREM
 * (au moins un organe actif), accord de C. Lacome du 16/12/2026. Masqué si Airtable ne répond pas.
 */
async function carnetDisponible(): Promise<boolean> {
  try {
    return carnetOuvert(await lireOrganes());
  } catch (e) {
    console.error("[en-tête] lecture des équipements impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return false;
  }
}

export async function EnTete({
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
  // Pastille rouge sur l'onglet Validation quand des analyses attendent (demande du 10/12/2026).
  const [aValider, maintenance] = await Promise.all([
    can(utilisateur.role, "valider_prelevement") ? compterAValider() : Promise.resolve(null),
    can(utilisateur.role, "consulter_suivis") ? carnetDisponible() : Promise.resolve(false),
  ]);
  // Ligne 1 : écrans de consultation ; ligne 2 : saisie, puis écrans réservés à l'administratrice (demande du 17/12/2026).
  type Onglet = { libelle: string; href: string; compte?: number };
  const consultation: Onglet[] = [
    ...ONGLETS.flatMap((o) => (o.href === "/exploitation" && (maintenance || actif === "Maintenance") ? [o, { libelle: "Maintenance", href: "/maintenance" }] : [o])),
    ...(accesContrat(utilisateur, "consulter_contrat") ? [{ libelle: "Contrat", href: "/contrat" }] : []),
  ];
  const saisie: Onglet[] = [
    ...(can(utilisateur.role, "saisir_passage") ? [{ libelle: "Saisie terrain", href: "/saisie" }] : []),
    ...(can(utilisateur.role, "deposer_rapport") ? [{ libelle: "Déposer un rapport", href: "/deposer" }] : []),
  ];
  const administration: Onglet[] = [
    ...(can(utilisateur.role, "valider_prelevement") ? [{ libelle: "Validation", href: "/validation", compte: aValider ?? 0 }] : []),
    ...(can(utilisateur.role, "corriger_saisie") ? [{ libelle: "Corrections", href: "/corrections" }] : []),
    ...(can(utilisateur.role, "exporter_bilan") ? [{ libelle: "Bilan mensuel", href: "/bilan" }] : []),
    ...(can(utilisateur.role, "gerer_comptes") ? [{ libelle: "Comptes", href: "/comptes" }] : []),
  ];
  const lienOnglet = (o: Onglet) => (
    <Link key={o.libelle} href={o.href} aria-current={o.libelle === actif ? "page" : undefined}>
      {o.libelle}
      {o.compte ? (
        <span className="pastille-compte">
          <span aria-hidden="true">{o.compte}</span>
          <span className="sr-only">{` (${o.compte} ${o.compte > 1 ? "analyses" : "analyse"} à valider)`}</span>
        </span>
      ) : null}
    </Link>
  );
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
        <div className="onglets-ligne">{consultation.map(lienOnglet)}</div>
        {saisie.length + administration.length > 0 && (
          <div className="onglets-ligne">
            {saisie.map(lienOnglet)}
            {administration.length > 0 && (
              <span className={saisie.length > 0 ? "onglets-groupe onglets-separe" : "onglets-groupe"}>{administration.map(lienOnglet)}</span>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
