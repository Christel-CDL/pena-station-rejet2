import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { historiserPrevision, lireMeteo } from "@/lib/airtable/exploitation";
import { lireReleves } from "@/lib/airtable/releves";
import { referentielDepuisCle } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import {
  capaciteStation,
  debitConseille,
  dernierNiveau,
  tauxRemplissage,
  dernierePrevision,
  paliersTestes,
  plafondQualite,
  volumeRuisselle,
} from "@/lib/meteo-debit";
import { dateCourte, dateLongue, nombre, pourcent } from "@/lib/format";
import { EnTete } from "@/components/EnTete";
import { lireParametresBassin } from "@/lib/airtable/parametres-bassin";
import { CLES_BASSIN, DEFINITIONS, valeursBassin, type ParametreBassin } from "@/lib/parametres-bassin";
import { ParametreForm } from "./ParametreForm";
import { lirePrevisionMeteoFrance, type ResultatPrevision } from "@/lib/meteofrance";
import { joursDepuis, mmPluie, runsHeureParis } from "@/lib/meteofrance-regles";

const A_RENSEIGNER = "à renseigner";
const texteOuManque = (v: number | null, unite: string) => (v === null ? A_RENSEIGNER : unite ? `${nombre(v)} ${unite}` : nombre(v));

export default async function MeteoPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const utilisateur = await getCurrentUser();
  if (!utilisateur) redirect("/login");
  if (!can(utilisateur.role, "consulter_suivis")) redirect("/login");

  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const referentiel = referentielDepuisCle(param("ref"), maintenantParis().date);
  const peutValider = can(utilisateur.role, "valider_prelevement");
  const apercu = peutValider && param("apercu") === "1";
  const parametresUrl: Record<string, string> = apercu ? { apercu: "1" } : {};

  let mesures, meteo, releves;
  try {
    [mesures, meteo, releves] = await Promise.all([lireMesures(), lireMeteo(), lireReleves()]);
  } catch (e) {
    console.error("[meteo] lecture Airtable impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return (
      <>
        <EnTete utilisateur={utilisateur} actif="Météo et débit" referentiel={referentiel} parametresUrl={parametresUrl} />
        <main className="tableau"><p role="alert" className="alerte">Les données Airtable sont momentanément inaccessibles. Réessayez dans quelques minutes.</p></main>
      </>
    );
  }

  // Paramètres du bassin : une lecture impossible laisse l'écran s'afficher, paramètres « à renseigner ».
  let parametres: ParametreBassin[] = [];
  let parametresLus = true;
  try {
    parametres = await lireParametresBassin();
  } catch (e) {
    parametresLus = false;
    console.error("[meteo] paramètres du bassin illisibles :", e instanceof Error ? e.message : "erreur inconnue");
  }
  const B = valeursBassin(parametres);
  const peutParametrer = can(utilisateur.role, "parametrer_bassin");

  // Prévision Météo-France (ARPEGE) ; à défaut, dernière prévision saisie dans la table MÉTÉO.
  let meteoFrance: ResultatPrevision;
  try {
    meteoFrance = await lirePrevisionMeteoFrance(maintenantParis().date);
  } catch (e) {
    meteoFrance = { etat: "erreur", motif: e instanceof Error ? e.message : "erreur inconnue" };
  }
  if (meteoFrance.etat === "erreur") console.error("[meteo] prévision Météo-France indisponible :", meteoFrance.motif);
  // Historique : la première prévision obtenue dans la journée est gardée dans la table MÉTÉO (demande du 17/12/2026).
  if (meteoFrance.etat === "ok") {
    try {
      await historiserPrevision(meteoFrance.prevision, meteoFrance.runs, maintenantParis().date, meteo);
    } catch (e) {
      console.error("[meteo] historique de la prévision non enregistré :", e instanceof Error ? e.message : "erreur inconnue");
    }
  }
  const prevision = meteoFrance.etat === "ok" ? meteoFrance.prevision : dernierePrevision(meteo);
  const absencePrevision =
    meteoFrance.etat === "non_configure"
      ? "Prévision Météo-France non configurée (identifiant d'application ou clé API à renseigner sur le serveur) et aucune prévision dans la table MÉTÉO."
      : meteoFrance.etat === "erreur"
        ? `Prévision Météo-France non obtenue (${meteoFrance.motif}) et aucune prévision dans la table MÉTÉO.`
        : "Aucune prévision disponible.";
  // Pluie de la période = somme des valeurs journalières affichées (au dixième) : même chiffre dans les cartes 1 et 2.
  const pluiePeriode = prevision?.total != null ? prevision.jours.reduce<number>((t, j) => t + Math.round((j ?? 0) * 10) / 10, 0) : null;
  const joursPrevision = prevision ? joursDepuis(prevision.debut, prevision.jours.length) : null;
  const nbJours = joursPrevision?.length ?? 0;
  const aujourdhui = maintenantParis().date;
  const ruissele = volumeRuisselle(pluiePeriode, B.surfaceHa, B.coefRuissellement);
  const niveau = dernierNiveau(releves.filter((r) => r.retenu || apercu));
  const taux = tauxRemplissage(niveau?.cm ?? null, B.hauteurMaxCm);
  const qualite = plafondQualite(mesures, referentiel, apercu);
  const paliers = paliersTestes(mesures, apercu);
  const capacite = capaciteStation(referentiel);
  const conseil = debitConseille(qualite, null, capacite);
  const lienApercu = `?${new URLSearchParams({ ...(param("ref") ? { ref: param("ref") as string } : {}), ...(apercu ? {} : { apercu: "1" }) })}`;

  return (
    <>
      <EnTete utilisateur={utilisateur} actif="Météo et débit" referentiel={referentiel} parametresUrl={parametresUrl} />
      <main className="tableau">
        <h1 className="titre-page">Météo et débit de rejet conseillé</h1>
        <p className="explication">
          Le calcul complet (volume ruisselé, volume d&apos;eau dans le bassin) est prévu en phase 3, après le raccordement des sondes de niveau et de l&apos;automate à l&apos;application.
          Cet écran montre dès maintenant ce qui est connu ; un paramètre manquant est signalé « {A_RENSEIGNER} », jamais remplacé par une valeur type.
          L&apos;application propose un débit : elle ne commande pas les pompes.
        </p>
        {peutValider && (
          <p className="filtre">
            <Link href={lienApercu} className="pastille" aria-current={apercu ? "true" : undefined}>
              {apercu ? "Masquer les données non validées" : "Aperçu : inclure les données non validées"}
            </Link>
          </p>
        )}

        <div className="cartes">
          <section className="carte">
            <h2>1 · Prévision</h2>
            <p className="chiffre">{pluiePeriode !== null ? `${mmPluie(pluiePeriode)} mm en ${nbJours} jours` : "—"}</p>
            {prevision ? (
              <>
                {/* Journées de 0 h à 24 h TU (de 1 h à 1 h, heure de Paris, en hiver) : cumul du modèle au point de grille. */}
                <ul className="pluie-jours" title="Pluie prévue par journée, de 0 h à 24 h TU">
                  {(joursPrevision ?? []).map((jour, i) => (
                    <li key={jour}>
                      {dateCourte(jour)}{jour === aujourdhui ? " (aujourd'hui)" : ""} : {prevision.jours[i] === null ? "non disponible" : `${mmPluie(prevision.jours[i] as number)} mm`}
                    </li>
                  ))}
                </ul>
                <p className="carte-note">
                  {meteoFrance.etat === "ok"
                    ? `Source : Météo-France, modèle ARPEGE, calcul du ${runsHeureParis(meteoFrance.runs)}, secteur de Mérignac.`
                    : `Source : ${prevision.source || "table MÉTÉO"}, prévision du ${dateLongue(prevision.date)}.`}
                </p>
              </>
            ) : (
              <p className="carte-note">{absencePrevision}</p>
            )}
          </section>
          <section className="carte">
            <h2>2 · Volume ruisselé</h2>
            <p className="chiffre">{ruissele === null ? "—" : `${nombre(ruissele)} m³ en ${nbJours} jours`}</p>
            <p className="carte-note">
              {joursPrevision ? `Du ${dateCourte(joursPrevision[0])} au ${dateCourte(joursPrevision[nbJours - 1])} : ` : ""}
              pluie prévue ({pluiePeriode === null ? "—" : `${mmPluie(pluiePeriode)}\u00a0mm`}) × surface du bassin versant ({texteOuManque(B.surfaceHa, "ha")}) × coefficient de ruissellement ({B.coefRuissellement === null ? A_RENSEIGNER : nombre(B.coefRuissellement)}).
            </p>
          </section>
          <section className="carte">
            <h2>3 · Niveau d&apos;eau du bassin</h2>
            <p className="chiffre">{niveau ? `${nombre(niveau.cm)} cm` : "—"}</p>
            <p className="carte-note">
              {niveau ? `Relevé le ${dateLongue(niveau.date)}${niveau.heure ? ` à ${niveau.heure}` : ""}.` : "Aucun niveau relevé."}
            </p>
            {niveau && (
              <p className="carte-note">
                Taux de remplissage :{" "}
                {taux !== null
                  ? <><strong>{pourcent(taux)}</strong>{` (${nombre(niveau.cm)} ÷ ${nombre(B.hauteurMaxCm as number)}\u00a0cm)`}</>
                  : `${A_RENSEIGNER} (hauteur du bassin)`}
              </p>
            )}
          </section>
          <section className="carte">
            <h2>4 · Débit conseillé</h2>
            <p className="chiffre">{conseil ? `${nombre(conseil.m3h)} m³/h` : "—"}</p>
            <p className="carte-note">
              {conseil
                ? `Plafond limitant : ${conseil.limitant}.${conseil.provisoire ? " Provisoire : le plafond « efficacité » n'est pas encore fixé." : ""}`
                : "Aucune analyse d'eaux traitées ne permet de calculer le plafond « qualité » pour ce référentiel."}
            </p>
          </section>
        </div>

        <section className="bloc" aria-labelledby="t-plafonds">
          <h2 id="t-plafonds">Les trois plafonds du débit</h2>
          <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-plafonds">
            <table className="conformite">
              <thead>
                <tr><th scope="col">Plafond</th><th scope="col">Valeur (m³/h)</th><th scope="col">Débit journalier (m³/j)</th><th scope="col">Calcul</th></tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Qualité (flux)</th>
                  <td>{qualite ? `${nombre(qualite.m3h)} m³/h` : "—"}</td>
                  <td>{qualite ? `${nombre(qualite.m3h * 24)} m³/j` : "—"}</td>
                  <td className="note">
                    Débit tel que concentration × débit × 24 h reste sous la VLE en flux ({referentiel}), pour le paramètre le plus limitant du dernier prélèvement d&apos;eaux traitées.
                    {qualite && (
                      <span className="unite">
                        {" "}{qualite.parametre} le {dateCourte(qualite.date)} : {nombre(qualite.fluxMaxGj)} g/j ÷ {nombre(qualite.concentrationMgL)} mg/L ÷ 24 h
                      </span>
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Efficacité</th>
                  <td>à fixer après les paliers 30 et 35 m³/h</td>
                  <td>—</td>
                  <td className="note">
                    Débit au-delà duquel l&apos;abattement chute, d&apos;après les paliers testés
                    {paliers.length > 0 ? ` (déjà testés : ${paliers.map(nombre).join(", ")} m³/h)` : ""}. Voir l&apos;écran <Link href="/efficacite">Efficacité</Link>.
                  </td>
                </tr>
                <tr>
                  <th scope="row">Capacité</th>
                  <td>{nombre(capacite)} m³/h</td>
                  <td>{nombre(capacite * 24)} m³/j</td>
                  <td className="note">
                    {referentiel === "VLE au 01/01/2027"
                      ? "Débit maximal conseillé avec les VLE au 01/01/2027 (C. Lacome, 09/12/2026)."
                      : "Débit nominal maximal de la station (palier Q6 du plan d'essais SOLREM)."}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="carte-note">
            Débit journalier = débit horaire × 24 h (fonctionnement continu), à comparer au débit de référence de l&apos;AP pour le rejet 2 : 1 012,17 m³/j.
            Si le bassin risque de déborder avec le débit conseillé, il faut arbitrer entre la qualité du rejet et le risque de surverse : cela relève de PENA, pas d&apos;un calcul automatique.
            {referentiel === "Proposition Antea vA" && " La proposition Antea vA (non validée) ne comporte pas de VLE en flux : choisissez un autre référentiel pour le plafond qualité."}
          </p>
        </section>

        <section className="bloc" aria-labelledby="t-bassin">
          <h2 id="t-bassin">Paramètres du bassin</h2>
          {!parametresLus && <p role="alert" className="alerte">Paramètres momentanément illisibles : ils sont traités comme « à renseigner ».</p>}
          <div className="defilement" tabIndex={0} role="region" aria-labelledby="t-bassin">
            <table className="conformite">
              <thead>
                <tr><th scope="col">Paramètre</th><th scope="col">Valeur</th><th scope="col">Source</th><th scope="col">Modifié le</th></tr>
              </thead>
              <tbody>
                {CLES_BASSIN.map((cle) => {
                  const d = DEFINITIONS[cle];
                  const p = parametres.find((x) => x.cle === cle);
                  const historique = p?.historique.split("\n").map((l) => l.trim()).filter(Boolean) ?? [];
                  return (
                    <tr key={cle}>
                      <th scope="row" className="note">{d.libelle}</th>
                      <td>{texteOuManque(B[cle], d.unite)}</td>
                      <td className="note">
                        {p?.source || "—"}
                        {historique.length > 0 && (
                          <details>
                            <summary>Historique ({historique.length})</summary>
                            <ol className="historique">{historique.map((l, i) => <li key={i}>{l}</li>)}</ol>
                          </details>
                        )}
                        {peutParametrer && p && (
                          <ParametreForm id={p.id} valeur={p.valeur === null ? "" : String(p.valeur).replace(".", ",")} source={p.source} unite={d.unite} aide={d.aide} />
                        )}
                      </td>
                      <td>{p?.modifieLe ? dateLongue(p.modifieLe) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="carte-note">
            Aucune valeur n&apos;est supposée : tant qu&apos;un paramètre est « à renseigner », le calcul qui en dépend n&apos;est pas fait.
            {peutParametrer ? " Chaque modification exige une source ; elle est signée, datée et conservée dans l'historique." : " Paramètres renseignés par l'administratrice ou le pilotage."}
          </p>
        </section>

        <section className="bloc" aria-labelledby="t-consigne">
          <h2 id="t-consigne">Appliquer la consigne (phase 3)</h2>
          <p>
            L&apos;application <strong>propose</strong> un débit ; l&apos;opérateur le valide. La commande et les sécurités restent dans l&apos;automate SOLREM :
            niveau haut, recirculation automatique en cas de non-conformité. Chaque validation sera tracée : date, auteur, débit conseillé et débit appliqué.
          </p>
        </section>
      </main>
    </>
  );
}
