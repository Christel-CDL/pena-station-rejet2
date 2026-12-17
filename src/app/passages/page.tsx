import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listerUtilisateurs } from "@/lib/airtable/utilisateurs";
import { lirePassages } from "@/lib/airtable/passages";
import { lireReleves } from "@/lib/airtable/releves";
import type { Releve } from "@/lib/airtable/releves-regles";
import { recapPassage } from "@/lib/exploitation";
import { Fenetre } from "@/components/Fenetre";
import {
  grilleMois,
  intervenantsPour,
  maintenantParis,
  organisationCourte,
  peutAnnuler,
  moisDepuisParametre,
  moisVoisin,
  statutAffiche,
  type Statut,
} from "@/lib/passages-regles";
import { dateCourte } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { PlanifierForm } from "./PlanifierForm";
import { annulerPassage } from "./actions";

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const CLASSE_STATUT: Record<Statut, string> = { "Prévu": "st-prevu", "Réalisé": "st-realise", "Non réalisé": "st-non", "Annulé": "st-annule" };

export default async function PassagesPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");
  const peutPlanifier = can(utilisateur.role, "planifier_passage");

  const sp = await searchParams;
  const maintenant = maintenantParis();
  const { annee, mois } = moisDepuisParametre(typeof sp.mois === "string" ? sp.mois : undefined, maintenant.date);
  const prefixe = `${annee}-${String(mois).padStart(2, "0")}`;

  let passages, utilisateurs;
  try {
    [passages, utilisateurs] = await Promise.all([lirePassages(), listerUtilisateurs()]);
  } catch (e) {
    console.error("[passages] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Passages" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }
  // Relevés liés aux passages réalisés (récapitulatif, demande du 17/12/2026) : lecture séparée, son échec ne bloque pas l'écran.
  let releves: Map<string, Releve> | null = null;
  try {
    releves = new Map((await lireReleves()).map((r) => [r.id, r]));
  } catch (e) {
    console.error("[passages] relevés illisibles :", e instanceof Error ? e.message : "erreur inconnue");
  }
  // Intervenant affiché avec son organisation (SOLREM ou personnel PENA), dans le calendrier comme dans la liste.
  const parId = new Map(utilisateurs.map((u) => [u.id, u]));
  const attribution = (ids: string[]) =>
    ids.map((id) => {
      const u = parId.get(id);
      if (!u) return "Compte retiré";
      const org = organisationCourte(u.organisation);
      return org ? `${u.nom} (${org})` : u.nom;
    }).join(", ") || "Non attribué";
  const intervenants = intervenantsPour(utilisateur.role, utilisateurs).map((u) => ({ id: u.id, nom: u.nom, organisation: u.organisation }));
  const duMois = passages
    .filter((p) => p.date.startsWith(prefixe))
    .map((p) => ({ ...p, affiche: statutAffiche(p, maintenant) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const parJour = new Map<string, typeof duMois>();
  for (const p of duMois) parJour.set(p.date, [...(parJour.get(p.date) ?? []), p]);

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Passages" />
      <main className="tableau">
        <h1 className="titre-page">Planning des passages</h1>

        <section className="carte" aria-labelledby="t-regles">
          <h2 id="t-regles">Fonctionnement</h2>
          <ol className="etapes">
            <li><strong>Planifier.</strong> SOLREM ou l&apos;administratrice crée le passage : date, créneau, intervenant (SOLREM ou personnel PENA dédié à la surveillance), motif. Le pilotage PENA planifie les passages de son personnel.</li>
            <li><strong>Prévenir.</strong> Rappel la veille à l&apos;intervenant ; alerte si un jour de pluie est prévu sans passage. <em>À venir (envoi des rappels et météo).</em></li>
            <li><strong>Confirmer sur place.</strong> L&apos;intervenant (SOLREM ou PENA) enregistre ses mesures sur son téléphone, onglet « Saisie terrain » : le passage passe « Réalisé ».</li>
            <li><strong>Contrôler.</strong> À 18 h, un passage prévu sans saisie s&apos;affiche « Non réalisé ». <em>L&apos;alerte à PENA et à CDL Expertises est à venir.</em></li>
          </ol>
        </section>

        <section className="carte" aria-labelledby="t-cal">
          <div className="barre-mois">
            <Link href={`?mois=${moisVoisin(annee, mois, -1)}`} className="bouton-secondaire" aria-label="Mois précédent">‹</Link>
            <h2 id="t-cal">{NOMS_MOIS[mois - 1]} {annee}</h2>
            <Link href={`?mois=${moisVoisin(annee, mois, 1)}`} className="bouton-secondaire" aria-label="Mois suivant">›</Link>
          </div>
          <p className="legende">
            {(["Réalisé", "Prévu", "Non réalisé", "Annulé"] as Statut[]).map((s) => <span key={s} className={`puce ${CLASSE_STATUT[s]}`}>{s}</span>)}
          </p>
          <div className="defilement" tabIndex={0} role="region" aria-label="Calendrier du mois">
            <table className="calendrier">
              <thead><tr>{["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((j) => <th key={j} scope="col">{j}</th>)}</tr></thead>
              <tbody>
                {grilleMois(annee, mois).map((semaine, i) => (
                  <tr key={i}>
                    {semaine.map((j) => (
                      <td key={j.date} className={`${j.dansLeMois ? "" : "hors-mois"} ${j.date === maintenant.date ? "aujourdhui" : ""}`}>
                        <span className="num-jour">{j.jour}</span>
                        {(parJour.get(j.date) ?? []).map((p) => (
                          <span key={p.id} className={`puce puce-passage ${CLASSE_STATUT[p.affiche]}`}>
                            {p.creneau || "—"} · {p.affiche}
                            <span className="attribue">{attribution(p.intervenantIds)}</span>
                          </span>
                        ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="carte" aria-labelledby="t-liste">
            <h2 id="t-liste">Passages de {NOMS_MOIS[mois - 1]}</h2>
            {duMois.length === 0 ? (
              <p className="vide">Aucun passage ce mois-ci.</p>
            ) : (
              <div className="defilement" tabIndex={0} role="region" aria-label="Liste des passages">
                <table className="conformite">
                  <thead><tr><th scope="col">Date</th><th scope="col">Créneau</th><th scope="col">Attribué à</th><th scope="col">Motif</th><th scope="col">Statut</th><th scope="col">Compte rendu</th>{peutPlanifier && <th scope="col">Action</th>}</tr></thead>
                  <tbody>
                    {duMois.map((p) => (
                      <tr key={p.id}>
                        <th scope="row">{dateCourte(p.date)}</th>
                        <td>{p.creneau || "—"}</td>
                        <td>{attribution(p.intervenantIds)}</td>
                        <td>{p.motif || "—"}{p.imprevu ? " (imprévu)" : ""}</td>
                        <td><span className={`puce ${CLASSE_STATUT[p.affiche]}`}>{p.affiche}</span></td>
                        <td>
                          {(() => {
                            const r = p.releveIds.map((id) => releves?.get(id)).find((x): x is Releve => !!x);
                            if (!r) return p.affiche === "Réalisé" ? (releves ? "Pas de relevé lié" : "Illisible") : "—";
                            return (
                              <Fenetre libelle="Compte rendu" titre={`Passage du ${dateCourte(p.date)}`}>
                                <dl className="recap-passage">
                                  {recapPassage(r).map((l) => (
                                    <div key={l.libelle}><dt>{l.libelle}</dt><dd>{l.valeur}</dd></div>
                                  ))}
                                </dl>
                              </Fenetre>
                            );
                          })()}
                        </td>
                        {peutPlanifier && (
                          <td>
                            {p.affiche === "Prévu" && peutAnnuler(utilisateur.role, p, utilisateurs) && (
                              <form action={annulerPassage}>
                                <input type="hidden" name="id" value={p.id} />
                                <button type="submit" className="bouton-secondaire">Annuler</button>
                              </form>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>

        <section className="carte formulaire-carte" aria-labelledby="t-plan">
            <h2 id="t-plan">Planifier un passage</h2>
            {peutPlanifier ? (
              <PlanifierForm
                intervenants={intervenants}
                intervenantParDefaut={intervenants.some((u) => u.id === utilisateur.id) ? utilisateur.id : undefined}
                aujourdhui={maintenant.date}
              />
            ) : (
              <p className="vide">La planification est réservée à SOLREM et à l&apos;administratrice. Vous consultez le planning.</p>
            )}
            <p className="note">Un passage non prévu se saisira directement depuis le téléphone (« Nouveau passage ») et apparaîtra en « Réalisé ».</p>
        </section>
      </main>
    </>
  );
}
