import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import {
  JOURNAL_FIELDS as J,
  PRELEVEMENTS_FIELDS as PR,
  REPORTINGS_FIELDS as R,
  RELEVES_FIELDS as RE,
  TABLE_PASSAGES,
  TABLES,
  TABLES_CONTRAT,
  TABLES_MESURE,
} from "./constants";
import { versReleve } from "./releves-regles";
import { versPrelevement } from "./mesures-regles";
import { versUtilisateur } from "./utilisateurs-regles";
import { lireInterventions, lireOrganes } from "./maintenance";
import { versPassage } from "@/lib/passages-regles";
import { nomOrgane } from "@/lib/maintenance";
import { estSolrem } from "@/lib/auth/roles";
import { STATUTS_REPORTING, type Poste, type StatutReporting } from "@/lib/contrat";
import { lireContenu, lireControles, type ContenuReporting, type Controle, type FaitsReporting, type Reporting } from "@/lib/reporting";

type Champs = Record<string, unknown>;
const texte = (v: unknown): string =>
  typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String((v as { name: unknown }).name) : "";
const liens = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function versReporting(id: string, c: Champs): Reporting | null {
  const situationId = liens(c[R.SITUATION])[0];
  const version = typeof c[R.VERSION] === "number" ? (c[R.VERSION] as number) : null;
  const statut = texte(c[R.STATUT]);
  if (!situationId || version === null || !(STATUTS_REPORTING as readonly string[]).includes(statut)) return null;
  return {
    id,
    situationId,
    version,
    debut: texte(c[R.DEBUT]),
    fin: texte(c[R.FIN]),
    genereLe: texte(c[R.GENERE_LE]),
    statut: statut as StatutReporting,
    contenu: lireContenu(texte(c[R.CONTENU])),
    controles: lireControles(texte(c[R.CONTROLES])),
    reponseLe: texte(c[R.REPONSE_LE]),
    corrections: texte(c[R.CORRECTIONS]),
    historique: texte(c[R.HISTORIQUE]),
  };
}

/** Toutes les versions des reportings. Droits vérifiés par l'appelant (accesContrat). */
export async function lireReportings(): Promise<Reporting[]> {
  return (await listRecords(TABLES_CONTRAT.REPORTINGS)).map((r) => versReporting(r.id, r.fields)).filter((x): x is Reporting => x !== null);
}

/**
 * Faits utiles au reporting, sans nom de personne : passages (intervenant SOLREM ou non), relevés retenus
 * (organisme SOLREM ou non), journal, prélèvements du rejet 2, carnet de maintenance (équipements nommés par repère).
 */
export async function lireFaitsReporting(postes: Poste[]): Promise<FaitsReporting> {
  const [passages, releves, journal, prelevements, utilisateurs, interventions, organes] = await Promise.all([
    listRecords(TABLE_PASSAGES),
    listRecords(TABLES_MESURE.RELEVES),
    listRecords(TABLES_MESURE.JOURNAL),
    listRecords(TABLES_MESURE.PRELEVEMENTS),
    listRecords(TABLES.UTILISATEURS),
    lireInterventions(),
    lireOrganes(),
  ]);
  const comptesSolrem = new Set(
    utilisateurs.map((u) => versUtilisateur(u.id, u.fields)).filter((u) => u !== null && estSolrem(u.organisation)).map((u) => u!.id),
  );
  const codePoste = new Map(postes.map((p) => [p.id, p.poste]));
  const nomEquipement = new Map(organes.map((o) => [o.id, nomOrgane(o)]));

  return {
    passages: passages
      .map((e) => versPassage(e.id, e.fields))
      .filter((p) => p !== null)
      .map((p) => ({ date: p!.date, statut: p!.statut, motif: p!.motif, solrem: p!.intervenantIds.some((id) => comptesSolrem.has(id)) })),
    releves: releves.flatMap((e) => {
      const r = versReleve(e.id, e.fields);
      if (!r || !r.retenu) return [];
      return [{ date: r.date, heure: r.heure, solrem: /solrem/i.test(texte(e.fields[RE.ORGANISME])), index: r.index, voyantBoues: r.voyantBoues, voyantHc: r.voyantHc }];
    }),
    journal: journal.flatMap((e) => {
      const date = texte(e.fields[J.DATE]);
      const titre = texte(e.fields[J.TITRE]);
      if (!date || !titre) return [];
      return [{ date, titre, type: texte(e.fields[J.TYPE]), statut: texte(e.fields[J.STATUT]), presenceSolrem: e.fields[J.PRESENCE_SOLREM] === true }];
    }),
    prelevements: prelevements.flatMap((e) => {
      const p = versPrelevement(e.id, e.fields);
      if (!p || (p.rejet && p.rejet !== "Rejet 2")) return [];
      const poste = liens(e.fields[PR.POSTE_CONTRAT]).map((id) => codePoste.get(id)).find((x) => x) ?? null;
      return [{ date: p.date, point: p.point, cadre: p.cadre, poste, valide: p.valide }];
    }),
    interventions: interventions.map((i) => ({
      date: i.date,
      nature: i.nature,
      equipements: i.equipements.map((id) => nomEquipement.get(id) ?? "Équipement").filter(Boolean),
      resultat: i.resultat,
      organisme: i.organisme,
    })),
  };
}

export async function creerReporting(v: {
  libelle: string;
  situationId: string;
  version: number;
  contenu: ContenuReporting;
  controles: Controle[];
  aujourdhui: string;
  historique: string;
}): Promise<string> {
  const r = await createRecord(TABLES_CONTRAT.REPORTINGS, {
    [R.LIBELLE]: v.libelle,
    [R.SITUATION]: [v.situationId],
    [R.VERSION]: v.version,
    [R.DEBUT]: v.contenu.periode.debut,
    [R.FIN]: v.contenu.periode.fin,
    [R.GENERE_LE]: v.aujourdhui,
    [R.STATUT]: "Soumis à SOLREM",
    [R.CONTENU]: JSON.stringify(v.contenu),
    [R.CONTROLES]: JSON.stringify(v.controles),
    [R.HISTORIQUE]: v.historique,
  });
  return r.id;
}

export async function marquerRemplace(id: string, historique: string): Promise<void> {
  await updateRecord(TABLES_CONTRAT.REPORTINGS, id, { [R.STATUT]: "Remplacé", [R.HISTORIQUE]: historique });
}

export async function enregistrerReponse(id: string, confirme: boolean, corrections: string, utilisateurId: string, aujourdhui: string, historique: string): Promise<void> {
  await updateRecord(TABLES_CONTRAT.REPORTINGS, id, {
    [R.STATUT]: confirme ? "Confirmé par SOLREM" : "Correction demandée",
    [R.REPONSE_LE]: aujourdhui,
    [R.REPONDU_PAR]: [utilisateurId],
    ...(confirme ? {} : { [R.CORRECTIONS]: corrections }),
    [R.HISTORIQUE]: historique,
  });
}
