import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireInterventions, lireOrganes } from "@/lib/airtable/maintenance";
import { maintenantParis } from "@/lib/passages-regles";
import { dateLongue, nombre } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import {
  carnetOuvert,
  dernierEtalonnage,
  derniereIntervention,
  echeance,
  filtrerParEquipement,
  nomOrgane,
  organeParDefaut,
  organesSaisissables,
  organismeParDefaut,
  trierCarnet,
  voitOperateur,
  type Organe,
} from "@/lib/maintenance";
import { AjoutIntervention } from "./AjoutIntervention";

function Echeance({ organe, e }: { organe: Organe; e: ReturnType<typeof echeance> }) {
  if (e.etat === "sans-periodicite") return <>Périodicité à renseigner (SOLREM)</>;
  if (e.etat === "jamais") return <>Tous les {nombre(e.periodiciteJours)} jours ; aucune intervention enregistrée</>;
  return (
    <>
      {e.etat === "depassee" && (
        <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Échéance dépassée" className="voyant">
          <title>Échéance dépassée</title>
          <rect x="2" y="2" width="12" height="12" fill="#C2410C" />
        </svg>
      )}{" "}
      {e.etat === "depassee" ? "Échéance dépassée depuis le " : "Prochaine échéance le "}
      {dateLongue(e.prochaine)} (tous les {nombre(e.periodiciteJours)} jours{organe.responsable ? `, ${organe.responsable}` : ""})
    </>
  );
}

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const equipementChoisi = typeof sp.equipement === "string" ? sp.equipement : "";
  const aujourdhui = maintenantParis().date;
  const peutSaisir = can(utilisateur.role, "saisir_maintenance");
  const montrerOperateur = voitOperateur(utilisateur.role);

  let organes: Organe[], interventions;
  try {
    [organes, interventions] = await Promise.all([lireOrganes(), lireInterventions()]);
  } catch (e) {
    console.error("[maintenance] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Maintenance" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const parId = new Map(organes.map((o) => [o.id, o]));
  const choix = organesSaisissables(organes);
  const choisi = equipementChoisi ? parId.get(equipementChoisi) : undefined;
  const etalonne = choisi ? dernierEtalonnage(interventions, choisi.id) : null;
  const derniere = choisi ? derniereIntervention(interventions, choisi.id) : null;
  const carnet = trierCarnet(filtrerParEquipement(interventions, choisi ? choisi.id : ""));

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Maintenance" />
      <main className="tableau">
        <h1 className="titre-page">Maintenance des équipements</h1>
        <p className="explication">
          Carnet chronologique des interventions sur les équipements de l&apos;unité de traitement du rejet 2 : étalonnages, vérifications,
          nettoyages, contre-lavages, réparations, vidanges. Repères et localisations suivent le PID de l&apos;installation transmis par SOLREM.
        </p>
        {organes.some((o) => o.actif && o.niveau === "Ensemble du contrat") && !organes.some((o) => o.actif && o.niveau !== "Ensemble du contrat") && (
          <p className="info">
            En attendant le PID de l&apos;installation, les interventions se rattachent aux ensembles du bordereau du contrat, sans repère ni localisation.
            Les organes (sondes, pompes, électrovannes…) seront ajoutés à réception du PID.
          </p>
        )}

        {!carnetOuvert(organes) ? (
          <p className="vide">
            Le carnet s&apos;ouvrira dès que la liste des équipements aura été saisie d&apos;après le PID de l&apos;installation, attendu de SOLREM.
          </p>
        ) : (
          <>
            <section className="bloc" aria-labelledby="t-carnet">
              <div className="bloc-titre">
                <h2 id="t-carnet">Carnet des maintenances</h2>
                {peutSaisir && (
                  <div className="bloc-action">
                    <AjoutIntervention
                      aujourdhui={aujourdhui}
                      equipements={choix.map((o) => ({ id: o.id, libelle: nomOrgane(o) + (o.localisation ? ` (${o.localisation})` : "") }))}
                      equipementParDefaut={organeParDefaut(choix, choisi?.id ?? "")}
                      organisme={organismeParDefaut(utilisateur.organisation)}
                      operateur={utilisateur.nom}
                    />
                  </div>
                )}
              </div>

              <form method="get" className="filtre-equipement" aria-label="Filtrer par équipement">
                <label>
                  Équipement
                  <select name="equipement" defaultValue={choisi?.id ?? ""}>
                    <option value="">Tous les équipements</option>
                    {[...organes].sort((a, b) => nomOrgane(a).localeCompare(nomOrgane(b), "fr", { numeric: true })).map((o) => (
                      <option key={o.id} value={o.id}>{nomOrgane(o)}{o.actif ? "" : " (retiré)"}</option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="bouton-secondaire">Afficher</button>
              </form>

              {choisi && (
                <dl className="fiche" aria-label={`Fiche de l'équipement ${nomOrgane(choisi)}`}>
                  <dt>Équipement</dt><dd>{nomOrgane(choisi)}{choisi.actif ? "" : " (retiré du service)"}</dd>
                  <dt>Localisation</dt><dd>{choisi.localisation || "À reprendre du PID"}</dd>
                  <dt>Responsable de l&apos;entretien</dt><dd>{choisi.responsable || "Non renseigné"}</dd>
                  <dt>Dernier étalonnage conforme</dt><dd>{etalonne ? dateLongue(etalonne) : "Aucun"}</dd>
                  <dt>Dernière intervention</dt><dd>{derniere ? dateLongue(derniere) : "Aucune"}</dd>
                  <dt>Échéance</dt><dd><Echeance organe={choisi} e={echeance(choisi, interventions, aujourdhui)} /></dd>
                </dl>
              )}

              {carnet.length === 0 ? (
                <p className="vide">{choisi ? "Aucune intervention enregistrée pour cet équipement." : "Aucune intervention enregistrée."}</p>
              ) : (
                <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-carnet">
                  <table className="conformite resultats carnet-maintenance">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Équipement</th>
                        <th scope="col">Localisation</th>
                        <th scope="col">Intervention</th>
                        <th scope="col">Observations et résultats</th>
                        <th scope="col">Intervenant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {carnet.map((i) => (
                        <tr key={i.id}>
                          <th scope="row"><time dateTime={i.date}>{dateLongue(i.date)}</time>{i.heure && <span className="note-ligne">{i.heure}</span>}</th>
                          <td>{i.equipements.map((id) => { const o = parId.get(id); return o ? nomOrgane(o) : "Équipement inconnu"; }).join(", ")}</td>
                          <td>{i.localisation || "—"}</td>
                          <td>{i.nature || "—"}</td>
                          <td>
                            {i.resultat && <strong>{i.resultat}</strong>}
                            {i.valeurs && <span className="note-ligne">{i.valeurs}</span>}
                            {i.observations && <span className="note-ligne">{i.observations}</span>}
                            {i.pieces.length > 0 && (
                              <ul className="pieces-jointes">
                                {i.pieces.map((p, k) => (
                                  <li key={k}><a href={p.url} target="_blank" rel="noopener noreferrer">{p.nom || `Pièce jointe ${k + 1}`}<span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span></a></li>
                                ))}
                              </ul>
                            )}
                            {i.origine === "Saisie directe Airtable" && <span className="note-ligne">Saisie directe dans Airtable, à valider</span>}
                          </td>
                          <td>{i.organisme || "—"}{montrerOperateur && i.operateur && <span className="note-ligne">{i.operateur}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <p className="carte-note">
              Les contre-lavages et nettoyages courants figurent au carnet seul, pas au journal d&apos;exploitation. Aucune échéance n&apos;est calculée
              tant que SOLREM n&apos;a pas donné la périodicité d&apos;étalonnage ou d&apos;entretien de l&apos;équipement.
            </p>
          </>
        )}
      </main>
    </>
  );
}
