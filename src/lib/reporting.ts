// Reporting SOLREM intersituation (décision de C. Lacome du 17/12/2026, docs/reporting-solrem.md).
// Module pur, testé (reporting.test.ts) : à chaque situation déposée, bilan de la période écoulée depuis la
// situation précédente, figé (JSON) et versionné ; contrôles de cohérence avec la situation et les engagements.
// Les contrôles signalent, ils ne bloquent pas : l'avis revient à l'administratrice, la décision au pilotage PENA.
// Aucun nom de personne dans le contenu : présences comptées en jours, opérateurs jamais repris.
import { estForfait, trierPostes, type Engagement, type Jalon, type Poste, type Situation, type StatutReporting } from "./contrat";

// ---------- Période ----------

const jourSuivant = (iso: string): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export function nombreDeJours(debut: string, fin: string): number {
  return Math.round((Date.parse(`${fin}T12:00:00Z`) - Date.parse(`${debut}T12:00:00Z`)) / 86_400_000) + 1;
}

/**
 * Période couverte : du lendemain de la situation précédente (non refusée) à la date de la situation ;
 * pour la première situation, depuis le premier jour de son mois.
 */
export function periodeReporting(s: Pick<Situation, "id" | "date">, situations: Pick<Situation, "id" | "date" | "bonAPayer">[]): { debut: string; fin: string } {
  const fin = s.date;
  const precedentes = situations.filter((x) => x.id !== s.id && x.date && x.date < fin && x.bonAPayer !== "Refusé").map((x) => x.date).sort();
  const derniere = precedentes.at(-1);
  return { debut: derniere ? jourSuivant(derniere) : `${fin.slice(0, 8)}01`, fin };
}

// ---------- Faits lus dans Airtable (préparés côté serveur, sans nom de personne) ----------

export type FaitsReporting = {
  passages: { date: string; statut: string; motif: string; solrem: boolean }[];
  releves: { date: string; heure: string; solrem: boolean; index: number | null; voyantBoues: string | null; voyantHc: string | null }[];
  journal: { date: string; type: string; titre: string; statut: string; presenceSolrem: boolean }[];
  prelevements: { date: string; point: string; cadre: string; poste: string | null; valide: boolean }[];
  interventions: { date: string; nature: string; equipements: string[]; resultat: string; organisme: string }[];
};

export type LigneReporting = { poste: string; libelle: string; unite: string; avancement: number | null; quantite: number | null; montantHT: number | null };

export type ContenuReporting = {
  format: 1;
  periode: { debut: string; fin: string; jours: number };
  situation: { nom: string; date: string; montantHT: number | null; lignes: LigneReporting[] };
  debutPhase2: string | null;
  presence: {
    jours: string[];
    sources: { journal: number; passages: number; releves: number };
    periode: { phase1: number; phase2: number };
    cumul: { phase1: number; phase2: number };
  };
  passages: { realises: number; nonRealises: number; annules: number; prevus: number; parMotif: [string, number][] };
  releves: { total: number; jours: number; solrem: number; voyantsRouges: { date: string; voyant: string }[] };
  analyses: {
    echantillons: number;
    nonValides: number;
    parPoint: [string, number][];
    parPoste: { poste: string; periode: number; cumul: number; deduits: number }[];
    dates: string[];
  };
  volume: { m3: number | null; de: string | null; a: string | null };
  recirculations: { date: string; titre: string }[];
  maintenance: { date: string; nature: string; equipements: string[]; resultat: string; organisme: string }[];
  journal: { date: string; type: string; titre: string; statut: string }[];
  jalons: { jalon: string; statut: string; reel: string; recale: string; prevu: string }[];
  engagements: { nom: string; type: string; poste: string; prevu: number | null; unite: string; constate: number | null; statut: string }[];
};

const dans = (d: string, p: { debut: string; fin: string }) => d >= p.debut && d <= p.fin;
const compter = (liste: string[]): [string, number][] => {
  const m = new Map<string, number>();
  for (const x of liste) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
};

/** Début de la phase 2 : début réel le plus ancien des jalons rattachés au poste 2.2 ; null s'il n'a pas commencé. */
export function debutPhase2(jalons: Jalon[], postes: Poste[]): string | null {
  const p22 = postes.find((p) => p.poste === "2.2");
  if (!p22) return null;
  const dates = jalons.filter((j) => (j.posteIds ?? []).includes(p22.id) && j.debutReel).map((j) => j.debutReel).sort();
  return dates[0] ?? null;
}

const phase = (date: string, d2: string | null): 1 | 2 => (d2 && date >= d2 ? 2 : 1);

/** Jours de présence SOLREM sur site : journal (case « Présence SOLREM »), passages réalisés, relevés SOLREM. */
function joursPresence(f: FaitsReporting, filtre: (d: string) => boolean) {
  const journal = new Set(f.journal.filter((e) => e.presenceSolrem && filtre(e.date)).map((e) => e.date));
  const passages = new Set(f.passages.filter((p) => p.solrem && p.statut === "Réalisé" && filtre(p.date)).map((p) => p.date));
  const releves = new Set(f.releves.filter((r) => r.solrem && filtre(r.date)).map((r) => r.date));
  const tous = new Set([...journal, ...passages, ...releves]);
  return { tous: [...tous].sort(), journal: journal.size, passages: passages.size, releves: releves.size };
}

/** Échantillons du suivi SOLREM (cadre « Suivi des performances SOLREM ») attribués à un poste du contrat. */
function analysesSolrem(f: FaitsReporting, d2: string | null) {
  return f.prelevements
    .filter((p) => /solrem/i.test(p.cadre))
    .map((p) => ({ ...p, posteRetenu: p.poste ?? (phase(p.date, d2) === 2 ? "2.2" : "2.1"), deduit: p.poste === null }));
}

/** Volume traité sur la période : écart d'index du compteur entre le dernier relevé avant la période (ou le premier de la période) et le dernier de la période. */
function volumePeriode(f: FaitsReporting, p: { debut: string; fin: string }): ContenuReporting["volume"] {
  const avecIndex = f.releves.filter((r) => r.index !== null).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const avant = avecIndex.filter((r) => r.date < p.debut).at(-1);
  const pendant = avecIndex.filter((r) => dans(r.date, p));
  const depart = avant ?? pendant[0];
  const arrivee = pendant.at(-1);
  if (!depart || !arrivee || depart === arrivee) return { m3: null, de: null, a: null };
  const m3 = (arrivee.index as number) - (depart.index as number);
  if (m3 < 0) return { m3: null, de: depart.date, a: arrivee.date };
  return { m3, de: depart.date, a: arrivee.date };
}

export function construireContenu(a: {
  periode: { debut: string; fin: string };
  situation: { nom: string; date: string; montantHT: number | null };
  lignes: LigneReporting[];
  faits: FaitsReporting;
  jalons: Jalon[];
  engagements: Engagement[];
  postes: Poste[];
}): ContenuReporting {
  const { periode: p, faits: f } = a;
  const d2 = debutPhase2(a.jalons, a.postes);
  const enPeriode = (d: string) => dans(d, p);
  const jusquaFin = (d: string) => d <= p.fin;

  const presence = joursPresence(f, enPeriode);
  const cumul = joursPresence(f, jusquaFin).tous;

  const passages = f.passages.filter((x) => enPeriode(x.date));
  const releves = f.releves.filter((x) => enPeriode(x.date));
  const analyses = analysesSolrem(f, d2);
  const analysesPeriode = analyses.filter((x) => enPeriode(x.date));
  const postesAnalyses = [...new Set(analyses.filter((x) => jusquaFin(x.date)).map((x) => x.posteRetenu))].sort();

  const codePoste = new Map(a.postes.map((x) => [x.id, x.poste]));
  const cumulPresence = { phase1: cumul.filter((d) => phase(d, d2) === 1).length, phase2: cumul.filter((d) => phase(d, d2) === 2).length };
  const cumulAnalyses = (poste: string) => analyses.filter((x) => jusquaFin(x.date) && x.posteRetenu === poste).length;

  return {
    format: 1,
    periode: { ...p, jours: nombreDeJours(p.debut, p.fin) },
    situation: { ...a.situation, lignes: a.lignes },
    debutPhase2: d2,
    presence: {
      jours: presence.tous,
      sources: { journal: presence.journal, passages: presence.passages, releves: presence.releves },
      periode: { phase1: presence.tous.filter((d) => phase(d, d2) === 1).length, phase2: presence.tous.filter((d) => phase(d, d2) === 2).length },
      cumul: cumulPresence,
    },
    passages: {
      realises: passages.filter((x) => x.statut === "Réalisé").length,
      nonRealises: passages.filter((x) => x.statut === "Non réalisé").length,
      annules: passages.filter((x) => x.statut === "Annulé").length,
      prevus: passages.filter((x) => x.statut === "Prévu").length,
      parMotif: compter(passages.filter((x) => x.statut === "Réalisé").map((x) => x.motif || "Motif non renseigné")),
    },
    releves: {
      total: releves.length,
      jours: new Set(releves.map((r) => r.date)).size,
      solrem: releves.filter((r) => r.solrem).length,
      voyantsRouges: releves.flatMap((r) => [
        ...(r.voyantBoues === "Rouge" ? [{ date: r.date, voyant: "Boues (décanteur)" }] : []),
        ...(r.voyantHc === "Rouge" ? [{ date: r.date, voyant: "Hydrocarbures" }] : []),
      ]),
    },
    analyses: {
      echantillons: analysesPeriode.length,
      nonValides: analysesPeriode.filter((x) => !x.valide).length,
      parPoint: compter(analysesPeriode.map((x) => x.point || "Point non renseigné")),
      parPoste: postesAnalyses.map((poste) => ({
        poste,
        periode: analysesPeriode.filter((x) => x.posteRetenu === poste).length,
        cumul: cumulAnalyses(poste),
        deduits: analyses.filter((x) => jusquaFin(x.date) && x.posteRetenu === poste && x.deduit).length,
      })),
      dates: [...new Set(analysesPeriode.map((x) => x.date))].sort(),
    },
    volume: volumePeriode(f, p),
    recirculations: f.journal.filter((e) => enPeriode(e.date) && e.type === "Recirculation").map((e) => ({ date: e.date, titre: e.titre })),
    maintenance: f.interventions.filter((x) => enPeriode(x.date)).sort((x, y) => x.date.localeCompare(y.date)),
    journal: f.journal.filter((e) => enPeriode(e.date)).sort((x, y) => x.date.localeCompare(y.date)).map(({ date, type, titre, statut }) => ({ date, type, titre, statut })),
    jalons: [...a.jalons]
      .sort((x, y) => x.jalon.localeCompare(y.jalon, "fr", { numeric: true }))
      .map((j) => ({
        jalon: j.jalon,
        statut: j.statut,
        prevu: [j.debutPrevu, j.finPrevue].filter(Boolean).join(" → "),
        recale: [j.debutRecale, j.finRecalee].filter(Boolean).join(" → "),
        reel: [j.debutReel, j.finReelle].filter(Boolean).join(" → "),
      })),
    engagements: a.engagements.map((e) => {
      const poste = (e.posteIds ?? []).map((id) => codePoste.get(id) ?? "").filter(Boolean).join(", ");
      let constate: number | null = null;
      if (e.type === "Suivi sur site" && poste === "2.1") constate = cumulPresence.phase1;
      else if (e.type === "Suivi sur site" && poste === "2.2") constate = cumulPresence.phase2;
      else if (e.type === "Analyses" && (poste === "2.1" || poste === "2.2") && e.quantitePrevue) constate = cumulAnalyses(poste);
      return { nom: e.nom, type: e.type, poste, prevu: e.quantitePrevue ?? null, unite: e.unite ?? "", constate, statut: e.statut };
    }),
  };
}

// ---------- Contrôles de cohérence ----------

export type StatutControle = "conforme" | "ecart" | "a_verifier" | "info";
export type Controle = { code: string; libelle: string; statut: StatutControle; detail: string };

export const LIBELLES_STATUT_CONTROLE: Record<StatutControle, string> = {
  conforme: "Cohérent",
  ecart: "Écart",
  a_verifier: "À vérifier",
  info: "Pour information",
};

/** Ligne facturée par une situation antérieure non refusée (cumul par poste). */
export type LigneAnterieure = { poste: string; avancement: number | null; quantite: number | null };

const eur = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
const pc = (x: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(x * 100)} %`;
const nb = (x: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(x);
const POSTES_CLAUSE_12_MOIS = ["2.1", "2.2", "2.3"];
// Écart toléré entre l'avancement facturé et l'avancement constaté (indicateur, pas une règle du contrat).
const MARGE_AVANCEMENT = 0.1;

export function controlerReporting(c: ContenuReporting, postes: Poste[], anterieures: LigneAnterieure[]): Controle[] {
  const r: Controle[] = [];
  const parCode = new Map(postes.map((p) => [p.poste, p]));
  const lignes = c.situation.lignes;

  // 1. Somme des lignes = montant HT déclaré.
  const somme = lignes.reduce((s, l) => s + (l.montantHT ?? 0), 0);
  if (c.situation.montantHT === null) r.push({ code: "somme", libelle: "Somme des lignes et montant HT", statut: "a_verifier", detail: "Montant HT de la situation non renseigné." });
  else if (lignes.length === 0) r.push({ code: "somme", libelle: "Somme des lignes et montant HT", statut: "a_verifier", detail: "Aucune ligne par poste : le détail de la situation n'a pas été saisi." });
  else {
    const ecart = Math.round((somme - c.situation.montantHT) * 100) / 100;
    r.push({
      code: "somme",
      libelle: "Somme des lignes et montant HT",
      statut: Math.abs(ecart) < 0.01 ? "conforme" : "ecart",
      detail: Math.abs(ecart) < 0.01 ? `${eur(somme)} HT, égal au montant déclaré.` : `Lignes : ${eur(somme)} HT ; montant déclaré : ${eur(c.situation.montantHT)} HT (écart ${eur(ecart)}).`,
    });
  }

  for (const l of lignes) {
    const p = parCode.get(l.poste);
    const titre = `Poste ${l.poste}${p ? ` · ${p.libelle}` : ""}`;
    if (!p) {
      r.push({ code: `poste-${l.poste}`, libelle: titre, statut: "ecart", detail: "Poste absent du bordereau." });
      continue;
    }
    // 2. Montant de la ligne = avancement × montant du poste, ou quantité × prix unitaire.
    if (estForfait(p)) {
      if (p.montant !== null && l.avancement !== null && l.montantHT !== null) {
        const attendu = Math.round(p.montant * l.avancement * 100) / 100;
        const ok = Math.abs(attendu - l.montantHT) <= 1;
        r.push({ code: `montant-${l.poste}`, libelle: `${titre} : montant`, statut: ok ? "conforme" : "ecart",
          detail: `${pc(l.avancement)} × ${eur(p.montant)} = ${eur(attendu)} ; facturé ${eur(l.montantHT)}.` });
      } else {
        r.push({ code: `montant-${l.poste}`, libelle: `${titre} : montant`, statut: "a_verifier",
          detail: p.pourMemoire ? "Poste pour mémoire (sans montant au bordereau) : prix à justifier." : "Avancement ou montant manquant." });
      }
    } else if (p.prixUnitaire && l.quantite !== null && l.montantHT !== null) {
      const attendu = Math.round(p.prixUnitaire * l.quantite * 100) / 100;
      r.push({ code: `montant-${l.poste}`, libelle: `${titre} : montant`, statut: Math.abs(attendu - l.montantHT) <= 1 ? "conforme" : "ecart",
        detail: `${nb(l.quantite)} ${p.unite} × ${eur(p.prixUnitaire)} = ${eur(attendu)} ; facturé ${eur(l.montantHT)}.` });
    } else {
      r.push({ code: `montant-${l.poste}`, libelle: `${titre} : montant`, statut: "a_verifier", detail: "Quantité ou prix unitaire manquant." });
    }

    // 3. Cumul facturé ≤ 100 % du forfait ou ≤ quantité du bordereau.
    const avant = anterieures.filter((x) => x.poste === l.poste);
    if (estForfait(p)) {
      const cumul = avant.reduce((s, x) => s + (x.avancement ?? 0), 0) + (l.avancement ?? 0);
      r.push({ code: `cumul-${l.poste}`, libelle: `${titre} : cumul facturé`, statut: cumul <= 1.0001 ? "conforme" : "ecart",
        detail: `Cumul avec les situations précédentes : ${pc(cumul)} du forfait.` });
    } else if (p.quantite) {
      const cumul = avant.reduce((s, x) => s + (x.quantite ?? 0), 0) + (l.quantite ?? 0);
      r.push({ code: `cumul-${l.poste}`, libelle: `${titre} : cumul facturé`, statut: cumul <= p.quantite + 1e-9 ? "conforme" : "ecart",
        detail: `Cumul avec les situations précédentes : ${nb(cumul)} ${p.unite} sur ${nb(p.quantite)} au bordereau.` });
    }

    // 4. Avancement des forfaits de suivi (2.1, 2.2) rapproché des journées et analyses constatées.
    if (l.poste === "2.1" || l.poste === "2.2") {
      const ph = l.poste === "2.1" ? "phase1" : "phase2";
      const cumulFacture = avant.reduce((s, x) => s + (x.avancement ?? 0), 0) + (l.avancement ?? 0);
      const engJours = c.engagements.find((e) => e.type === "Suivi sur site" && e.poste === l.poste && e.prevu);
      const engAnalyses = c.engagements.find((e) => e.type === "Analyses" && e.poste === l.poste && e.prevu);
      const jours = c.presence.cumul[ph];
      const analyses = c.analyses.parPoste.find((x) => x.poste === l.poste)?.cumul ?? 0;
      const indicateurs: number[] = [];
      const textes: string[] = [];
      if (engJours?.prevu) {
        indicateurs.push(Math.min(1, jours / engJours.prevu));
        textes.push(`${jours} journée${jours > 1 ? "s" : ""} de présence sur ${engJours.prevu} minimum`);
      }
      if (engAnalyses?.prevu) {
        indicateurs.push(Math.min(1, analyses / engAnalyses.prevu));
        textes.push(`${analyses} échantillon${analyses > 1 ? "s" : ""} sur ${engAnalyses.prevu} prévus`);
      }
      if (indicateurs.length > 0) {
        const constate = Math.max(...indicateurs);
        r.push({
          code: `avancement-${l.poste}`,
          libelle: `${titre} : avancement facturé et constaté`,
          statut: cumulFacture <= constate + MARGE_AVANCEMENT ? "conforme" : "a_verifier",
          detail: `Facturé en cumul : ${pc(cumulFacture)}. Constaté : ${textes.join(" ; ")} (au mieux ${pc(constate)}). Indicateur, pas une règle du contrat.`,
        });
      }
    }

    // 5. Postes à l'unité suivis sur site.
    if (l.poste === "2.8" && l.quantite !== null) {
      const constate = new Set(c.maintenance.filter((m) => m.nature === "Maintenance corrective" && /solrem/i.test(m.organisme)).map((m) => m.date)).size;
      r.push({ code: "constat-2.8", libelle: `${titre} : jours facturés et constatés`, statut: l.quantite <= constate ? "conforme" : "a_verifier",
        detail: `${nb(l.quantite)} J facturé${l.quantite > 1 ? "s" : ""} ; ${constate} jour${constate > 1 ? "s" : ""} de maintenance corrective par SOLREM au carnet sur la période.` });
    }
    if (l.poste === "2.3" && l.quantite !== null) {
      const mois = c.periode.jours / 30.44;
      const jalon = c.jalons.find((j) => j.jalon.startsWith("4."));
      const commence = Boolean(jalon?.reel);
      r.push({ code: "constat-2.3", libelle: `${titre} : mois facturés`, statut: commence && l.quantite <= Math.ceil(mois) ? "conforme" : "a_verifier",
        detail: `${nb(l.quantite)} mois facturé${l.quantite > 1 ? "s" : ""} pour une période de ${c.periode.jours} jours${commence ? "" : " ; l'accompagnement n'a pas de début réel au planning"}.` });
    }

    // 6. Postes pour mémoire : à justifier (changement de média au carnet pour le remplacement des médias).
    if (p.pourMemoire) {
      const medias = c.maintenance.filter((m) => m.nature === "Changement de média").length;
      r.push({ code: `memoire-${l.poste}`, libelle: `${titre} : poste pour mémoire`, statut: "a_verifier",
        detail: `Poste hors montant commandé : commande ou accord préalable à vérifier.${l.poste.startsWith("3.") ? ` Changement${medias > 1 ? "s" : ""} de média au carnet sur la période : ${medias}.` : ""}` });
    }
  }

  // 7. Clause de 12 mois minimum pour les postes 2.1, 2.2 et 2.3.
  const clause = lignes.filter((l) => POSTES_CLAUSE_12_MOIS.includes(l.poste)).map((l) => l.poste);
  if (clause.length > 0) {
    r.push({ code: "clause-12-mois", libelle: "Engagement minimal de 12 mois", statut: "info",
      detail: `Postes ${clause.join(", ")} facturés : activables pour un engagement d'au moins 12 mois (offre financière VF, « Limites de l'offre »).` });
  }

  // 8. Engagements chiffrés : constaté en cumul.
  for (const e of c.engagements.filter((x) => x.prevu !== null && x.constate !== null)) {
    r.push({ code: `engagement-${e.nom}`, libelle: e.nom, statut: "info",
      detail: `${e.constate} constaté${(e.constate ?? 0) > 1 ? "s" : ""} en cumul pour ${e.prevu} ${e.unite || "prévu(s)"}.` });
  }

  // 9. Données de la période à valider.
  if (c.analyses.nonValides > 0) {
    r.push({ code: "analyses-a-valider", libelle: "Analyses de la période", statut: "a_verifier",
      detail: `${c.analyses.nonValides} échantillon${c.analyses.nonValides > 1 ? "s" : ""} encore à valider par l'administratrice.` });
  }
  return r;
}

/** Postes facturés antérieurement : lignes des autres situations non refusées. */
export function lignesAnterieures(
  situationId: string,
  situations: Pick<Situation, "id" | "bonAPayer">[],
  lignes: { situationId: string; posteId: string; avancement: number | null; quantite: number | null }[],
  postes: Poste[],
): LigneAnterieure[] {
  const refusees = new Set(situations.filter((s) => s.bonAPayer === "Refusé").map((s) => s.id));
  const code = new Map(postes.map((p) => [p.id, p.poste]));
  return lignes
    .filter((l) => l.situationId !== situationId && !refusees.has(l.situationId) && code.has(l.posteId))
    .map((l) => ({ poste: code.get(l.posteId) as string, avancement: l.avancement, quantite: l.quantite }));
}

/** Lignes de la situation pour le reporting, dans l'ordre du bordereau. */
export function lignesPourReporting(
  situationId: string,
  lignes: { situationId: string; posteId: string; avancement: number | null; quantite: number | null; montantHT: number | null }[],
  postes: Poste[],
): LigneReporting[] {
  const parId = new Map(postes.map((p) => [p.id, p]));
  const ordre = trierPostes(postes).map((p) => p.poste);
  return lignes
    .filter((l) => l.situationId === situationId && parId.has(l.posteId))
    .map((l) => {
      const p = parId.get(l.posteId) as Poste;
      return { poste: p.poste, libelle: p.libelle, unite: p.unite ?? "", avancement: l.avancement, quantite: l.quantite, montantHT: l.montantHT };
    })
    .sort((a, b) => ordre.indexOf(a.poste) - ordre.indexOf(b.poste));
}

// ---------- Versions et réponses de SOLREM ----------

export type Reporting = {
  id: string;
  situationId: string;
  version: number;
  debut: string;
  fin: string;
  genereLe: string;
  statut: StatutReporting;
  contenu: ContenuReporting | null;
  controles: Controle[];
  reponseLe: string;
  corrections: string;
  historique: string;
};

/** Version en cours d'une situation (la plus haute), null si aucune. */
export function versionCourante(reportings: Reporting[], situationId: string): Reporting | null {
  return reportings.filter((r) => r.situationId === situationId).sort((a, b) => b.version - a.version)[0] ?? null;
}

export function libelleReporting(nomSituation: string, version: number): string {
  return `Reporting ${nomSituation} · v${version}`;
}

/** Réponse de SOLREM : confirmer, ou demander une correction motivée (une demande par ligne). */
export function controlerReponse(r: Reporting | null, reponse: string, corrections: string): { ok: true; confirme: boolean; demandes: string[] } | { ok: false; erreur: string } {
  if (!r) return { ok: false, erreur: "Aucun reporting à confirmer pour cette situation." };
  if (r.statut !== "Soumis à SOLREM") return { ok: false, erreur: "Cette version du reporting n'attend plus de réponse : elle ne se modifie pas." };
  if (reponse === "confirmer") return { ok: true, confirme: true, demandes: [] };
  if (reponse !== "corriger") return { ok: false, erreur: "Choisissez : confirmer le reporting ou demander une correction." };
  const demandes = corrections.split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x.length > 0);
  if (demandes.length === 0 || demandes.some((d) => d.length < 5)) return { ok: false, erreur: "Indiquez chaque correction demandée sur une ligne, avec son motif (5 caractères au moins)." };
  return { ok: true, confirme: false, demandes };
}

/** Nouvelle version : par l'administratrice, tant que l'avis n'est pas donné ; motif obligatoire après une première version. */
export function controlerRegeneration(courante: Reporting | null, motif: string): { ok: true; version: number } | { ok: false; erreur: string } {
  if (!courante) return { ok: true, version: 1 };
  if (motif.trim().length < 5) return { ok: false, erreur: "Indiquez ce qui a été corrigé avant de générer une nouvelle version." };
  return { ok: true, version: courante.version + 1 };
}

const json = <T>(t: string, defaut: T): T => {
  try {
    return t ? (JSON.parse(t) as T) : defaut;
  } catch {
    return defaut;
  }
};

export function lireContenu(t: string): ContenuReporting | null {
  const c = json<ContenuReporting | null>(t, null);
  return c && c.format === 1 ? c : null;
}

export function lireControles(t: string): Controle[] {
  const c = json<unknown>(t, []);
  return Array.isArray(c) ? (c as Controle[]).filter((x) => x && typeof x.code === "string" && typeof x.statut === "string") : [];
}

/** Synthèse des contrôles pour la liste des situations. */
export function bilanControles(cs: Controle[]): { ecarts: number; aVerifier: number } {
  return { ecarts: cs.filter((c) => c.statut === "ecart").length, aVerifier: cs.filter((c) => c.statut === "a_verifier").length };
}
