import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { lireCommentaires } from "@/lib/airtable/commentaires";
import { maintenantParis } from "@/lib/passages-regles";
import { construireBilan, libelleMois, moisDepuis, moisPrecedent, type PrelevementBilan } from "@/lib/bilan-mensuel";
import type { Ligne } from "@/lib/vue-ensemble";
import type { Seuil } from "@/lib/conformite/regles";
import { concentration, dateLongue, flux as texteFlux, nombre } from "@/lib/format";
import { methodeVolume } from "@/lib/volume-compteur";
import { EnTete } from "@/components/EnTete";
import { Voyant } from "@/components/Voyant";
import { TITRE_APP } from "@/lib/app";
import { Imprimer } from "./Imprimer";

// Bilan mensuel d'autosurveillance du rejet 2 pour l'inspection (décision du 09/12/2026).
// Page imprimable : le PDF est produit par le navigateur (« Enregistrer au format PDF »).
// Réservé à la permission « exporter_bilan » (administratrice), revérifiée ici.

const enMicro = (l: Ligne) => l.parametre.famille === "Métaux";

function vleConcentration(s: Seuil | null, micro: boolean): string {
  if (!s) return "—";
  if (s.concMin !== null && s.concMax !== null) return `${nombre(s.concMin)} – ${nombre(s.concMax)}`;
  if (s.concMax === null) return "—";
  return concentration(s.concMax, false, null, s.unite || "mg/L", micro);
}

function TableauPrelevement({ p }: { p: PrelevementBilan }) {
  const v = p.volume;
  return (
    <section className="carte bilan-prelevement" aria-labelledby={`p-${p.prelevement.id}`}>
      <h3 id={`p-${p.prelevement.id}`}>
        Prélèvement du {dateLongue(p.prelevement.date)}
        {p.libelle.includes("n°") ? ` (${p.libelle.slice(p.libelle.indexOf("n°"))})` : ""}
        {p.avantFinition ? " — sortie du décanteur lamellaire, avant l'unité de finition" : ""}
      </h3>
      <dl className="fiche">
        <dt>Point</dt><dd>{p.prelevement.point}</dd>
        <dt>Laboratoire, rapport</dt><dd>{[p.prelevement.laboratoire, p.prelevement.numeroRapport].filter(Boolean).join(" · ") || "—"}</dd>
        <dt>Type, cadre</dt><dd>{[p.prelevement.type, p.prelevement.cadre].filter(Boolean).join(" · ") || "—"}</dd>
        <dt>Volume du jour</dt>
        <dd>
          {v ? `${nombre(v.m3)} m³ (${methodeVolume(v, p.prelevement.debitM3h)})` : "non renseigné : flux non calculé"}
        </dd>
        <dt>Devenir des eaux</dt><dd>{p.recircule ? "Recirculées vers le bassin : pas de rejet, ni flux ni conformité" : p.prelevement.devenir || "Rejeté au milieu"}</dd>
      </dl>
      <div className="defilement">
        <table className="conformite bilan-table">
          <caption className="sr">Résultats du prélèvement du {dateLongue(p.prelevement.date)}</caption>
          <thead>
            <tr>
              <th scope="col">Paramètre</th>
              <th scope="col">Résultat</th>
              <th scope="col">VLE concentration</th>
              <th scope="col">Concentration</th>
              <th scope="col">Flux du jour</th>
              <th scope="col">VLE flux</th>
              <th scope="col">Flux</th>
              <th scope="col">Réserve du laboratoire</th>
            </tr>
          </thead>
          <tbody>
            {p.lignes.map((l) => (
              <tr key={l.parametre.id}>
                <th scope="row">{l.parametre.nom}</th>
                <td>{concentration(l.mesure.valeur, l.mesure.inferieurLQ, l.mesure.lq, l.mesure.unite, enMicro(l))}{l.mesure.inferieurLQ ? " (< LQ)" : ""}</td>
                <td>{vleConcentration(l.seuil, enMicro(l))}</td>
                <td><Voyant etat={l.etatConcentration} /></td>
                <td>{l.flux === null ? "—" : l.flux.type === "pas_de_rejet" ? "Pas de rejet" : texteFlux(l.flux.gj, l.flux.type === "inferieur")}</td>
                <td>{l.seuil?.fluxMax != null ? texteFlux(l.seuil.fluxMax) : "—"}</td>
                <td><Voyant etat={l.etatFlux} /></td>
                <td>{l.reserves.join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function BilanPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "exporter_bilan")) redirect("/");

  const sp = await searchParams;
  const aujourdhui = maintenantParis().date;
  const mois = moisDepuis(typeof sp.mois === "string" ? sp.mois : undefined) ?? moisPrecedent(aujourdhui);

  let b;
  try {
    const [mesures, commentaires] = await Promise.all([lireMesures(), lireCommentaires()]);
    b = construireBilan(mesures, commentaires, mois);
  } catch (e) {
    console.error("[bilan] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Bilan mensuel" />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  const s = b.synthese;
  const rejetes = b.prelevements.filter((p) => !p.recircule);
  const depassements = rejetes.filter((p) => p.depassementsConcentration.length > 0 || p.depassementsFlux.length > 0);
  const nonInterpretables = rejetes.filter((p) => p.nonInterpretables.length > 0);
  const seuilsAppliques = new Map<string, Ligne>();
  for (const p of b.prelevements) for (const l of p.lignes) if (l.seuil && !seuilsAppliques.has(l.parametre.id)) seuilsAppliques.set(l.parametre.id, l);

  return (
    <>
      <div className="ecran-seulement">
        <EnTete utilisateur={utilisateur} actif="Bilan mensuel" />
      </div>
      <main className="tableau bilan">
        <form className="carte ecran-seulement bilan-choix" method="get">
          <label htmlFor="mois">Mois du bilan</label>
          <input id="mois" name="mois" type="month" defaultValue={mois} max={aujourdhui.slice(0, 7)} required />
          <button type="submit" className="bouton-secondaire">Afficher</button>
          <Imprimer />
          <p className="explication">
            Dans la fenêtre d&apos;impression, choisir « Enregistrer au format PDF ». Seuls les prélèvements validés figurent au bilan.
          </p>
        </form>

        <header className="bilan-entete">
          <p className="bilan-emetteur">PENA Métaux, Mérignac — {TITRE_APP}</p>
          <h1>Bilan mensuel d&apos;autosurveillance du rejet 2 — {libelleMois(mois)}</h1>
          <p>
            Période du {dateLongue(b.debut)} au {dateLongue(b.fin)} · Référentiel appliqué : {b.referentiel} (arrêté préfectoral du 23/01/2023) ·
            Établi le {dateLongue(aujourdhui)}
          </p>
        </header>

        <section className="carte" aria-labelledby="t-synthese">
          <h2 id="t-synthese">1. Synthèse</h2>
          <ul>
            {s.prelevements === 0 ? (
              <li>Aucun prélèvement validé au rejet 2 ce mois.</li>
            ) : (
              <>
                <li>{s.prelevements} prélèvement{s.prelevements > 1 ? "s" : ""} validé{s.prelevements > 1 ? "s" : ""} au rejet 2 ({s.rejetes} rejeté{s.rejetes > 1 ? "s" : ""} au milieu, {s.recircules} recirculé{s.recircules > 1 ? "s" : ""} vers le bassin).</li>
                <li>Dépassements de VLE en concentration : {s.depassementsConcentration} ; en flux : {s.depassementsFlux}.</li>
              </>
            )}
            {depassements.map((p) => (
              <li key={p.prelevement.id}>
                {dateLongue(p.prelevement.date)}
                {p.depassementsConcentration.length > 0 && ` — concentration : ${p.depassementsConcentration.join(", ")}`}
                {p.depassementsFlux.length > 0 && ` — flux : ${p.depassementsFlux.join(", ")}`}
              </li>
            ))}
            {nonInterpretables.map((p) => (
              <li key={`ni-${p.prelevement.id}`}>
                {dateLongue(p.prelevement.date)} — non interprétable (limite de quantification supérieure à la VLE) : {p.nonInterpretables.join(", ")}
              </li>
            ))}
            {b.nonValides > 0 && <li>{b.nonValides} prélèvement{b.nonValides > 1 ? "s" : ""} du mois en cours de validation, non repris dans ce bilan.</li>}
            <li>
              Paramètres de l&apos;arrêté non analysés ce mois :{" "}
              {b.parametresNonAnalyses.length > 0 ? b.parametresNonAnalyses.join(", ") : "aucun"}. La fréquence de chaque paramètre est fixée par l&apos;arrêté (art. 9.2.4).
            </li>
          </ul>
        </section>

        <section aria-labelledby="t-resultats">
          <h2 id="t-resultats" className="bilan-titre">2. Résultats et conformité</h2>
          {b.prelevements.length === 0 ? (
            <p className="carte">Aucun prélèvement validé au rejet 2 pour ce mois.</p>
          ) : (
            b.prelevements.map((p) => <TableauPrelevement key={p.prelevement.id} p={p} />)
          )}
        </section>

        <section className="carte" aria-labelledby="t-journal">
          <h2 id="t-journal">3. Journal d&apos;exploitation</h2>
          {b.journal.length === 0 ? (
            <p>Aucun événement enregistré pour ce mois.</p>
          ) : (
            <div className="defilement">
              <table className="conformite bilan-table bilan-journal">
                <caption className="sr">Événements d&apos;exploitation du mois</caption>
                {/* Largeurs fixes : Événement et Incidence équilibrées, Type étroit (« Intervention laboratoire » sur 2 lignes). */}
                <colgroup><col className="col-date" /><col className="col-type" /><col className="col-texte" /><col className="col-texte" /><col className="col-statut" /></colgroup>
                <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Événement</th><th scope="col">Incidence</th><th scope="col">Statut</th></tr></thead>
                <tbody>
                  {b.journal.map((e) => (
                    <tr key={e.id}>
                      <td>{dateLongue(e.date)}</td>
                      <td>{e.type || "—"}</td>
                      <th scope="row">{e.titre}{e.description ? ` — ${e.description}` : ""}</th>
                      <td>{e.incidence || "—"}</td>
                      <td>{e.statut || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="carte" aria-labelledby="t-regles">
          <h2 id="t-regles">4. Règles réglementaires appliquées</h2>
          <ul>
            <li>Arrêté préfectoral du 23/01/2023, art. 4.3.9.1 : la conformité du rejet 2 s&apos;apprécie en concentration ET en flux ; les deux sont jugés séparément.</li>
            <li>Flux du jour = concentration × volume du jour. Volume du jour, dans cet ordre : volume mesuré sur 24 h ; sinon écart d&apos;index du compteur de l&apos;unité entre le relevé du jour du prélèvement et le relevé précédent, ramené à 24 h (relevés espacés de plus de 24 h : tout l&apos;écart est attribué au jour du prélèvement, majorant) ; à défaut, débit de traitement lors de la mesure × 24 h. VLE en flux : valeurs de l&apos;arrêté pour le rejet 2 (débit de référence 1 012,17 m³/j).</li>
            <li>Résultat inférieur à la limite de quantification (LQ) : noté « &lt; LQ », jamais 0 ; conforme si la LQ est inférieure ou égale à la VLE, sinon non interprétable.</li>
            <li>pH : plage 5,5 – 8,5.</li>
            <li>Eaux recirculées vers le bassin (sur indication de l&apos;exploitant SOLREM) : pas de rejet au milieu, donc ni flux ni conformité.</li>
            <li>Réserves du laboratoire reprises telles quelles (accréditation retirée, délai d&apos;analyse dépassé).</li>
          </ul>
          {seuilsAppliques.size > 0 && (
            <div className="defilement">
              <table className="conformite bilan-table">
                <caption>VLE appliquées ({b.referentiel})</caption>
                <thead><tr><th scope="col">Paramètre</th><th scope="col">Concentration</th><th scope="col">Flux</th><th scope="col">Source</th></tr></thead>
                <tbody>
                  {[...seuilsAppliques.values()].map((l) => (
                    <tr key={l.parametre.id}>
                      <th scope="row">{l.parametre.nom}</th>
                      <td>{vleConcentration(l.seuil, enMicro(l))}</td>
                      <td>{l.seuil?.fluxMax != null ? texteFlux(l.seuil.fluxMax) : "—"}</td>
                      <td>{l.seuil?.source || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="carte" aria-labelledby="t-commentaires">
          <h2 id="t-commentaires">5. Commentaires d&apos;analyse validés</h2>
          <p className="explication">Commentaires d&apos;interprétation, distincts des règles réglementaires ci-dessus.</p>
          {b.commentaires.length === 0 ? (
            <p>Aucun commentaire validé pour ce mois.</p>
          ) : (
            b.commentaires.map((c) => (
              <article key={c.id} className="bilan-commentaire">
                <h3>{c.titre}</h3>
                <p>{c.texte}</p>
                <p className="explication">{c.redigePar} · {dateLongue(c.date)} · {c.statut}{c.valideLe ? ` le ${dateLongue(c.valideLe)}` : ""}</p>
              </article>
            ))
          )}
        </section>

        <p className="explication bilan-pied">
          Document établi à partir des résultats validés dans l&apos;application de suivi du rejet 2. Les rapports d&apos;essais des laboratoires font foi.
        </p>
        <p className="ecran-seulement"><Link href="/resultats">Retour aux résultats</Link></p>
      </main>
    </>
  );
}
