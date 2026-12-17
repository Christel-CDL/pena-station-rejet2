import { describe, expect, it } from "vitest";
import { lireLignesDepot, type Engagement, type Jalon, type Poste, type Situation } from "./contrat";
import {
  bilanControles,
  construireContenu,
  controlerRegeneration,
  controlerReponse,
  controlerReporting,
  debutPhase2,
  lignesAnterieures,
  lignesPourReporting,
  lireContenu,
  lireControles,
  periodeReporting,
  versionCourante,
  type FaitsReporting,
  type Reporting,
} from "./reporting";

const poste = (id: string, p: string, montant: number | null, extra: Partial<Poste> = {}): Poste => ({
  id, poste: p, libelle: `Poste ${p}`, chapitre: "", montant, pourMemoire: false, facture: 0, unite: "Forfait", quantite: 1, prixUnitaire: montant, ...extra,
});
const POSTES: Poste[] = [
  poste("p11", "1.1", 5330),
  poste("p21", "2.1", 14190),
  poste("p22", "2.2", 19460),
  poste("p23", "2.3", 44910, { unite: "mois", quantite: 9, prixUnitaire: 4990 }),
  poste("p28", "2.8", 4770, { unite: "J", quantite: 9, prixUnitaire: 530 }),
  poste("p32", "3.2", null, { pourMemoire: true, prixUnitaire: null }),
];
const situation = (id: string, date: string, extra: Partial<Situation> = {}): Situation => ({
  id, nom: `Situation ${id}`, date, montantHT: 1000, bonAPayer: "À examiner", avis: null, commentaireAvis: "", avisLe: "",
  decisionLe: "", motifDecision: "", deposeeLe: "", pdf: null, historique: "", ...extra,
});
const jalon = (j: string, posteIds: string[], debutReel = ""): Jalon => ({
  id: j, jalon: j, debutPrevu: "", finPrevue: "", debutRecale: "", finRecalee: "", debutReel, finReelle: "", cause: "", statut: "En cours", posteIds,
});
const engagement = (nom: string, type: string, posteIds: string[], quantitePrevue: number | null, unite = ""): Engagement => ({
  id: nom, nom, type, prevu: "", realise: "", statut: "En cours", dateConstat: "", quantitePrevue, unite, posteIds,
});
const ENGAGEMENTS = [
  engagement("Journées phase 1", "Suivi sur site", ["p21"], 12, "journées (minimum)"),
  engagement("Analyses phase 1", "Analyses", ["p21"], 40, "analyses"),
  engagement("Clause 12 mois", "Clause", [], 12, "mois"),
];

const FAITS: FaitsReporting = {
  passages: [
    { date: "2026-11-30", statut: "Réalisé", motif: "Point sur site", solrem: true },
    { date: "2026-12-02", statut: "Réalisé", motif: "Prélèvement laboratoire", solrem: true },
    { date: "2026-12-05", statut: "Réalisé", motif: "Point sur site", solrem: false },
    { date: "2026-12-08", statut: "Annulé", motif: "Point sur site", solrem: true },
  ],
  releves: [
    { date: "2026-11-25", heure: "10:00", solrem: true, index: 795, voyantBoues: null, voyantHc: null },
    { date: "2026-12-02", heure: "09:00", solrem: true, index: 1554, voyantBoues: "Vert", voyantHc: "Vert" },
    { date: "2026-12-15", heure: "09:00", solrem: true, index: 2029, voyantBoues: "Rouge", voyantHc: "Vert" },
  ],
  journal: [
    { date: "2026-11-24", type: "Intervention laboratoire", titre: "Mesure 24 h", statut: "", presenceSolrem: true },
    { date: "2026-12-10", type: "Incident", titre: "Réparation du regard", statut: "Résolu", presenceSolrem: true },
    { date: "2026-12-11", type: "Recirculation", titre: "Recirculation vers le bassin", statut: "", presenceSolrem: false },
  ],
  prelevements: [
    { date: "2026-11-25", point: "Bassin (eaux brutes)", cadre: "Suivi des performances SOLREM", poste: "2.1", valide: true },
    { date: "2026-12-02", point: "Bassin (eaux brutes)", cadre: "Suivi des performances SOLREM", poste: null, valide: true },
    { date: "2026-12-02", point: "Sortie résine (eaux traitées)", cadre: "Suivi des performances SOLREM", poste: null, valide: false },
    { date: "2026-12-03", point: "Regard du rejet", cadre: "Autosurveillance arrêté préfectoral", poste: null, valide: true },
  ],
  interventions: [
    { date: "2026-12-09", nature: "Maintenance corrective", equipements: ["P1 – Pompe"], resultat: "Conforme", organisme: "SOLREM" },
    { date: "2026-12-12", nature: "Changement de média", equipements: ["R1 – Résine"], resultat: "Conforme", organisme: "SOLREM" },
  ],
};

describe("reporting : période", () => {
  it("du lendemain de la situation précédente non refusée à la date de la situation", () => {
    const s = situation("3", "2026-12-29");
    const toutes = [situation("1", "2026-10-30", { bonAPayer: "Validé" }), situation("2", "2026-11-27", { bonAPayer: "Validé" }), situation("2b", "2026-12-15", { bonAPayer: "Refusé" }), s];
    expect(periodeReporting(s, toutes)).toEqual({ debut: "2026-11-28", fin: "2026-12-29" });
  });
  it("première situation : depuis le premier jour de son mois", () => {
    const s = situation("1", "2026-10-30");
    expect(periodeReporting(s, [s])).toEqual({ debut: "2026-10-01", fin: "2026-10-30" });
  });
});

describe("reporting : contenu de la période", () => {
  const jalons = [jalon("1. Installation", ["p21"], "2026-11-17"), jalon("2. Pilotage", ["p22"], "2026-12-07")];
  const contenu = construireContenu({
    periode: { debut: "2026-11-28", fin: "2026-12-29" },
    situation: { nom: "Situation 3", date: "2026-12-29", montantHT: 3000 },
    lignes: [{ poste: "2.1", libelle: "Poste 2.1", unite: "Forfait", avancement: 0.1, quantite: null, montantHT: 1419 }],
    faits: FAITS,
    jalons,
    engagements: ENGAGEMENTS,
    postes: POSTES,
  });

  it("phase 2 au début réel du jalon rattaché au poste 2.2", () => {
    expect(debutPhase2(jalons, POSTES)).toBe("2026-12-07");
    expect(debutPhase2([jalon("2.", ["p22"])], POSTES)).toBeNull();
  });

  it("jours de présence SOLREM : journal, passages réalisés, relevés ; cumul depuis le début, par phase", () => {
    expect(contenu.periode.jours).toBe(32);
    expect(contenu.presence.jours).toEqual(["2026-11-30", "2026-12-02", "2026-12-10", "2026-12-15"]);
    expect(contenu.presence.periode).toEqual({ phase1: 2, phase2: 2 });
    // Cumul : + 24/11 (journal) et 25/11 (relevé) avant la période.
    expect(contenu.presence.cumul).toEqual({ phase1: 4, phase2: 2 });
    expect(contenu.presence.sources).toEqual({ journal: 1, passages: 2, releves: 2 });
    expect(contenu.passages).toMatchObject({ realises: 3, annules: 1, parMotif: [["Point sur site", 2], ["Prélèvement laboratoire", 1]] });
  });

  it("analyses SOLREM seulement, poste rattaché d'après la date à défaut de lien ; autosurveillance écartée", () => {
    expect(contenu.analyses.echantillons).toBe(2);
    expect(contenu.analyses.nonValides).toBe(1);
    expect(contenu.analyses.parPoste).toEqual([{ poste: "2.1", periode: 2, cumul: 3, deduits: 2 }]);
  });

  it("volume du compteur, recirculations, voyants rouges, carnet ; engagements constatés", () => {
    expect(contenu.volume).toEqual({ m3: 2029 - 795, de: "2026-11-25", a: "2026-12-15" });
    expect(contenu.recirculations).toHaveLength(1);
    expect(contenu.releves.voyantsRouges).toEqual([{ date: "2026-12-15", voyant: "Boues (décanteur)" }]);
    expect(contenu.maintenance).toHaveLength(2);
    expect(contenu.engagements.map((e) => [e.nom, e.constate])).toEqual([["Journées phase 1", 4], ["Analyses phase 1", 3], ["Clause 12 mois", null]]);
  });

  it("se relit depuis le JSON enregistré ; contenu illisible = null", () => {
    expect(lireContenu(JSON.stringify(contenu))).toEqual(contenu);
    expect(lireContenu("{pas du json")).toBeNull();
    expect(lireControles("[]")).toEqual([]);
  });

  it("contrôles : somme, montant, cumul, avancement constaté, clause, analyses à valider", () => {
    const cs = controlerReporting(contenu, POSTES, [{ poste: "2.1", avancement: 0.75, quantite: null }]);
    const par = (code: string) => cs.find((c) => c.code === code);
    expect(par("somme")?.statut).toBe("ecart"); // 1 419 € pour 3 000 € déclarés
    expect(par("montant-2.1")?.statut).toBe("conforme");
    expect(par("cumul-2.1")).toMatchObject({ statut: "conforme", detail: "Cumul avec les situations précédentes : 85 % du forfait." });
    // 85 % facturés pour 4/12 journées (33 %) et 3/40 analyses (7,5 %) : à vérifier.
    expect(par("avancement-2.1")?.statut).toBe("a_verifier");
    expect(par("clause-12-mois")?.statut).toBe("info");
    expect(par("analyses-a-valider")?.statut).toBe("a_verifier");
    expect(bilanControles(cs)).toEqual({ ecarts: 1, aVerifier: 2 });
  });
});

describe("reporting : postes à l'unité et pour mémoire", () => {
  const base = construireContenu({
    periode: { debut: "2026-12-01", fin: "2026-12-31" },
    situation: { nom: "S", date: "2026-12-31", montantHT: 1590 },
    lignes: [
      { poste: "2.8", libelle: "Technicien", unite: "J", avancement: null, quantite: 2, montantHT: 1060 },
      { poste: "2.3", libelle: "Accompagnement", unite: "mois", avancement: null, quantite: 1, montantHT: 530 },
      { poste: "3.2", libelle: "Résine", unite: "Forfait", avancement: 1, quantite: null, montantHT: 29200 },
    ],
    faits: FAITS,
    jalons: [jalon("4. Accompagnement", ["p23"])],
    engagements: [],
    postes: POSTES,
  });
  const cs = controlerReporting(base, POSTES, [{ poste: "2.8", avancement: null, quantite: 8 }]);
  const par = (code: string) => cs.find((c) => c.code === code);

  it("quantité × prix unitaire, cumul ≤ quantité du bordereau", () => {
    expect(par("montant-2.8")?.statut).toBe("conforme");
    expect(par("cumul-2.8")?.statut).toBe("ecart"); // 8 + 2 > 9
    expect(par("montant-2.3")?.statut).toBe("ecart"); // 1 × 4 990 ≠ 530
  });
  it("2.8 rapproché de la maintenance corrective SOLREM ; 2.3 sans début réel ; poste pour mémoire à justifier", () => {
    expect(par("constat-2.8")?.statut).toBe("a_verifier"); // 2 J pour 1 jour constaté
    expect(par("constat-2.3")?.statut).toBe("a_verifier");
    expect(par("memoire-3.2")?.detail).toContain("Changement de média au carnet sur la période : 1.");
    expect(par("montant-3.2")?.statut).toBe("a_verifier");
  });
});

describe("reporting : lignes et cumuls", () => {
  const lignes = [
    { situationId: "s1", posteId: "p21", avancement: 0.15, quantite: null, montantHT: 2128.5 },
    { situationId: "s2", posteId: "p21", avancement: 0.6, quantite: null, montantHT: 8514 },
    { situationId: "s3", posteId: "p21", avancement: 0.5, quantite: null, montantHT: 7095 },
    { situationId: "s4", posteId: "p28", avancement: null, quantite: 1, montantHT: 530 },
  ];
  const situations = [situation("s1", "2026-10-30"), situation("s2", "2026-11-27"), situation("s3", "2026-12-10", { bonAPayer: "Refusé" }), situation("s4", "2026-12-29")];
  it("cumul antérieur : situations non refusées, hors situation examinée", () => {
    expect(lignesAnterieures("s4", situations, lignes, POSTES)).toEqual([
      { poste: "2.1", avancement: 0.15, quantite: null },
      { poste: "2.1", avancement: 0.6, quantite: null },
    ]);
  });
  it("lignes de la situation, dans l'ordre du bordereau", () => {
    expect(lignesPourReporting("s4", lignes, POSTES)).toEqual([{ poste: "2.8", libelle: "Poste 2.8", unite: "J", avancement: null, quantite: 1, montantHT: 530 }]);
  });
});

describe("reporting : réponses et versions", () => {
  const rep = (version: number, statut: Reporting["statut"]): Reporting => ({
    id: `r${version}`, situationId: "s", version, debut: "", fin: "", genereLe: "", statut, contenu: null, controles: [], reponseLe: "", corrections: "", historique: "",
  });
  it("version courante = la plus haute", () => {
    expect(versionCourante([rep(1, "Remplacé"), rep(2, "Soumis à SOLREM")], "s")?.version).toBe(2);
    expect(versionCourante([], "s")).toBeNull();
  });
  it("SOLREM confirme, ou demande une correction motivée ligne par ligne, une seule fois par version", () => {
    expect(controlerReponse(rep(1, "Soumis à SOLREM"), "confirmer", "")).toEqual({ ok: true, confirme: true, demandes: [] });
    expect(controlerReponse(rep(1, "Soumis à SOLREM"), "corriger", " \n").ok).toBe(false);
    expect(controlerReponse(rep(1, "Soumis à SOLREM"), "corriger", "Présence du 24/11 non comptée\n\n  Passage du 02/12 l'après-midi ")).toEqual({
      ok: true, confirme: false, demandes: ["Présence du 24/11 non comptée", "Passage du 02/12 l'après-midi"],
    });
    expect(controlerReponse(rep(1, "Confirmé par SOLREM"), "confirmer", "").ok).toBe(false);
    expect(controlerReponse(null, "confirmer", "").ok).toBe(false);
  });
  it("nouvelle version : motif obligatoire après la première", () => {
    expect(controlerRegeneration(null, "")).toEqual({ ok: true, version: 1 });
    expect(controlerRegeneration(rep(1, "Correction demandée"), "").ok).toBe(false);
    expect(controlerRegeneration(rep(1, "Correction demandée"), "Relevé du 24/11 rattaché")).toEqual({ ok: true, version: 2 });
  });
});

describe("dépôt : lignes par poste", () => {
  it("forfait en % de la situation, unité en quantité ; montant obligatoire", () => {
    const r = lireLignesDepot({ "montant-p21": "1 419", "avancement-p21": "10", "montant-p28": "1060", "quantite-p28": "2", "avancement-p22": "5" }, POSTES);
    expect(r.erreurs).toEqual(["Poste 2.2 : montant HT manquant."]);
    expect(r.lignes).toEqual([
      { posteId: "p21", poste: "2.1", libelle: "Poste 2.1", avancement: 0.1, quantite: null, montantHT: 1419 },
      { posteId: "p28", poste: "2.8", libelle: "Poste 2.8", avancement: null, quantite: 2, montantHT: 1060 },
    ]);
  });
  it("refuse un avancement hors 0–100 %, une quantité manquante, l'absence de ligne", () => {
    expect(lireLignesDepot({ "montant-p21": "100", "avancement-p21": "120" }, POSTES).erreurs).toHaveLength(1);
    expect(lireLignesDepot({ "montant-p28": "100" }, POSTES).erreurs[0]).toContain("quantité facturée (J)");
    expect(lireLignesDepot({}, POSTES).erreurs).toEqual(["Indiquez au moins un poste facturé (montant et avancement ou quantité)."]);
  });
});
