import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { lireMesures } from "@/lib/airtable/mesures";
import { lireReleves } from "@/lib/airtable/releves";
import { referentielDepuisCle } from "@/lib/conformite/regles";
import { maintenantParis } from "@/lib/passages-regles";
import {
  PERIODES,
  celluleCsv,
  construireResultats,
  estMetal,
  libelleDevenir,
  periodeDepuis,
  reperesCellule,
  uniteColonne,
  valeurCellule,
} from "@/lib/resultats";

const nombreCsv = (n: number) => new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 6, useGrouping: false }).format(n);

/**
 * Export Excel (CSV « ; », UTF-8 avec BOM) du tableau « Tous les résultats – eaux traitées ».
 * Réservé à la permission « exporter » (administratrice, pilotage), revérifiée ici.
 */
export async function GET(request: Request): Promise<Response> {
  const utilisateur = await getCurrentUser();
  if (!utilisateur || !can(utilisateur.role, "exporter")) return new Response("Accès refusé.", { status: 403 });

  const sp = new URL(request.url).searchParams;
  const aujourdhui = maintenantParis().date;
  const referentiel = referentielDepuisCle(sp.get("ref") ?? undefined, aujourdhui);
  const periode = periodeDepuis(sp.get("periode") ?? undefined);
  const apercu = can(utilisateur.role, "valider_prelevement") && sp.get("apercu") === "1";

  let r;
  try {
    const [mesures, releves] = await Promise.all([lireMesures(), lireReleves()]);
    r = construireResultats(mesures, releves, referentiel, apercu, periode, aujourdhui);
  } catch (e) {
    console.error("[resultats] export impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return new Response("Données momentanément inaccessibles.", { status: 503 });
  }

  const entete = [
    "Date", "Prélèvement", "Point", "Rejet au milieu", "Débit (m³/h)", "N° de rapport", "Laboratoire", "Validé CDL",
    ...r.colonnes.map((p) => (uniteColonne(p) ? `${p.nom} (${uniteColonne(p)})` : p.nom)),
  ];
  const lignes = r.lignes.map((l) => [
    l.prelevement.date,
    l.libelle,
    l.avantFinition ? "Sortie du décanteur (avant finition)" : "Sortie de l'unité de finition",
    l.avantFinition ? "Oui" : libelleDevenir(l.prelevement.devenir),
    l.prelevement.debitM3h === null ? "" : nombreCsv(l.prelevement.debitM3h),
    l.prelevement.numeroRapport,
    l.prelevement.laboratoire,
    l.prelevement.valide ? "Oui" : "Non",
    ...r.colonnes.map((p) => {
      const c = l.cellules.get(p.id);
      if (!c) return "";
      const reperes = reperesCellule(c);
      const depasse = c.etat === "non_conforme" ? " (> seuil)" : "";
      const partielle = c.manquants && c.manquants.length > 0 ? " *" : "";
      return `${valeurCellule(c.mesure, estMetal(p), nombreCsv)}${partielle}${reperes ? ` ${reperes}` : ""}${depasse}`;
    }),
  ]);
  const notes = [
    [],
    [`Rejet 2, eaux traitées. Seuils comparés : ${referentiel}${referentiel === "Proposition Antea vA" ? " (proposition non validée)" : ""}. Période : ${PERIODES[periode]}. Extrait le ${aujourdhui}.`],
    ["< : inférieur à la limite de quantification (valeur = LQ, jamais 0). ▲ : accréditation retirée par le laboratoire. # : délai de mise en analyse dépassé. ⚠ : LQ supérieure au seuil, non interprétable. (> seuil) : au-dessus du seuil choisi."],
    ["Colonne vide : paramètre non analysé ce jour-là. Métaux totaux en mg/L, calculés (somme des composants, < LQ comptés à la LQ) ; * : somme partielle, composants non analysés."],
  ];
  const csv = [entete, ...lignes, ...notes].map((ligne) => ligne.map(celluleCsv).join(";")).join("\r\n");
  console.info("[resultats] export");
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rejet2-resultats-${aujourdhui}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
