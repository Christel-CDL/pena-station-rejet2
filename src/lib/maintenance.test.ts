import { describe, expect, it } from "vitest";
import {
  carnetOuvert,
  controlerPiece,
  dernierEtalonnage,
  echeance,
  filtrerParEquipement,
  libelleIntervention,
  nomOrgane,
  organeParDefaut,
  organesSaisissables,
  organismeParDefaut,
  trierCarnet,
  typePiece,
  validerIntervention,
  versIntervention,
  versOrgane,
  voitOperateur,
  type Intervention,
  type Organe,
} from "./maintenance";
import { EQUIPEMENTS_FIELDS as E, MAINTENANCES_FIELDS as M } from "./airtable/constants";
import { can } from "./auth/roles";

const organe = (id: string, o: Partial<Organe> = {}): Organe => ({
  id, nom: `Sonde ${id}`, repere: id, niveau: "Organe", localisation: "", responsable: "SOLREM", periodiciteJours: null, actif: true, ensembles: [], ...o,
});
const inter = (id: string, o: Partial<Intervention> = {}): Intervention => ({
  id, date: "2027-01-15", heure: "", equipements: ["pH1"], localisation: "", nature: "Étalonnage", resultat: "Conforme",
  valeurs: "", observations: "", organisme: "SOLREM", operateur: "Opérateur", pieces: [], origine: "Application", ...o,
});

describe("équipements du carnet", () => {
  it("écarte les lignes du contrat et lit les organes", () => {
    expect(versOrgane("r1", { [E.NOM]: "Pompe de reprise", [E.NIVEAU]: "Ensemble du contrat", [E.ACTIF]: true })?.niveau).toBe("Ensemble du contrat");
    expect(versOrgane("r1b", { [E.NOM]: "Pompe de reprise", [E.NIVEAU]: "Autre" })).toBeNull();
    expect(versOrgane("r2", { [E.NOM]: "Pompe de reprise" })).toBeNull();
    const o = versOrgane("r3", { [E.NOM]: "Sonde pH", [E.NIVEAU]: { name: "Organe" }, [E.REPERE]: "pH 1", [E.ACTIF]: true, [E.PERIODICITE_JOURS]: 30, [E.ENSEMBLE]: ["recX"] });
    expect(o).toMatchObject({ repere: "pH 1", actif: true, periodiciteJours: 30, ensembles: ["recX"] });
    expect(versOrgane("r4", { [E.NOM]: "Décanteur lamellaire", [E.NIVEAU]: "Ouvrage" })?.actif).toBe(false);
  });
  it("n'ouvre le carnet qu'avec au moins un organe actif", () => {
    expect(carnetOuvert([])).toBe(false);
    expect(carnetOuvert([organe("a", { actif: false })])).toBe(false);
    expect(carnetOuvert([organe("a")])).toBe(true);
  });
  it("ne propose que les organes actifs, triés par repère", () => {
    expect(organesSaisissables([organe("pH 2"), organe("pH 10"), organe("pH 1", { actif: false })]).map((o) => o.id)).toEqual(["pH 2", "pH 10"]);
    expect(nomOrgane({ repere: "pH 1", nom: "Sonde pH" })).toBe("pH 1 – Sonde pH");
    expect(nomOrgane({ repere: "", nom: "Sonde pH" })).toBe("Sonde pH");
    expect(organeParDefaut([organe("a")], "a")).toBe("a");
    expect(organeParDefaut([organe("a")], "b")).toBe("");
  });
});

describe("lecture du carnet", () => {
  it("ignore les interventions supprimées et lit la localisation reprise", () => {
    expect(versIntervention("i", { [M.DATE]: "2027-01-15", [M.SUPPRIME_LE]: "2027-01-20" })).toBeNull();
    const i = versIntervention("i", {
      [M.DATE]: "2027-01-15", [M.EQUIPEMENT]: ["pH1"], [M.LOCALISATION]: ["Amont filtration"], [M.NATURE]: { name: "Étalonnage" },
      [M.PIECES]: [{ filename: "certificat.pdf", url: "https://exemple.test/c.pdf" }, { filename: "vide" }],
    });
    expect(i).toMatchObject({ localisation: "Amont filtration", nature: "Étalonnage", pieces: [{ nom: "certificat.pdf", url: "https://exemple.test/c.pdf" }] });
  });
  it("trie du plus récent au plus ancien et filtre par équipement", () => {
    const l = [inter("a", { date: "2027-01-13" }), inter("b", { date: "2027-01-15", heure: "09:00" }), inter("c", { date: "2027-01-15", heure: "14:00", equipements: ["MES1"] })];
    expect(trierCarnet(l).map((i) => i.id)).toEqual(["c", "b", "a"]);
    expect(filtrerParEquipement(l, "MES1").map((i) => i.id)).toEqual(["c"]);
    expect(filtrerParEquipement(l, "")).toHaveLength(3);
  });
  it("cache le nom de l'opérateur aux comptes en lecture", () => {
    expect(voitOperateur("lecture")).toBe(false);
    expect(voitOperateur("prestataire")).toBe(true);
    expect(voitOperateur("pilotage")).toBe(true);
    expect(voitOperateur("admin")).toBe(true);
  });
});

describe("étalonnage et échéance", () => {
  const l = [
    inter("a", { date: "2027-01-01" }),
    inter("b", { date: "2027-02-01", resultat: "Non conforme" }),
    inter("c", { date: "2027-01-20", nature: "Nettoyage" }),
  ];
  it("retient le dernier étalonnage conforme", () => {
    expect(dernierEtalonnage(l, "pH1")).toBe("2027-01-01");
    expect(dernierEtalonnage(l, "MES1")).toBeNull();
  });
  it("ne calcule aucune échéance sans périodicité", () => {
    expect(echeance(organe("pH1"), l, "2027-03-01")).toEqual({ etat: "sans-periodicite" });
  });
  it("calcule l'échéance à partir du dernier étalonnage conforme", () => {
    expect(echeance(organe("pH1", { periodiciteJours: 30 }), l, "2027-01-20")).toEqual({ etat: "a-jour", prochaine: "2027-01-31", periodiciteJours: 30 });
    expect(echeance(organe("pH1", { periodiciteJours: 30 }), l, "2027-02-01").etat).toBe("depassee");
  });
  it("prend la dernière intervention pour un organe jamais étalonné", () => {
    expect(echeance(organe("F", { periodiciteJours: 7 }), [inter("x", { equipements: ["F"], nature: "Contre-lavage", resultat: "Sans objet", date: "2027-01-10" })], "2027-01-12"))
      .toEqual({ etat: "a-jour", prochaine: "2027-01-17", periodiciteJours: 7 });
    expect(echeance(organe("G", { periodiciteJours: 7 }), [], "2027-01-12")).toEqual({ etat: "jamais", periodiciteJours: 7 });
  });
});

describe("saisie d'une intervention", () => {
  const organes = [organe("pH1"), organe("old", { actif: false })];
  const ok = { date: "2027-01-15", heure: "09:30", equipement: "pH1", nature: "Étalonnage", resultat: "Conforme", valeurs: "tampons 7 et 10", observations: "", organisme: "SOLREM", operateur: "  Jean   Dupont " };
  it("accepte une saisie complète et nettoie le nom", () => {
    const v = validerIntervention(ok, "2027-01-15", organes);
    expect(v.ok && v.valeur.operateur).toBe("Jean Dupont");
    expect(v.ok && v.valeur.equipement.id).toBe("pH1");
  });
  it("refuse une date future, une heure invalide, un organe retiré ou inconnu", () => {
    expect(validerIntervention({ ...ok, date: "2027-01-16" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, date: "2027-02-30" }, "2027-03-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, heure: "25:00" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, equipement: "old" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, equipement: "inconnu" }, "2027-01-15", organes).ok).toBe(false);
  });
  it("exige nature, résultat, organisme et opérateur dans les listes", () => {
    expect(validerIntervention({ ...ok, nature: "Réparation" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, resultat: "" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, organisme: "Inconnu" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, operateur: "  " }, "2027-01-15", organes).ok).toBe(false);
  });
  it("exige des observations quand le résultat est non conforme", () => {
    expect(validerIntervention({ ...ok, resultat: "Non conforme" }, "2027-01-15", organes).ok).toBe(false);
    expect(validerIntervention({ ...ok, resultat: "Non conforme", observations: "Dérive de 0,3 unité" }, "2027-01-15", organes).ok).toBe(true);
  });
  it("nomme l'enregistrement par date, repère et nature", () => {
    expect(libelleIntervention("2027-01-15", { repere: "pH 1", nom: "Sonde pH" }, "Étalonnage")).toBe("2027-01-15 pH 1 Étalonnage");
  });
  it("propose l'organisme selon l'organisation du compte", () => {
    expect(organismeParDefaut("SOLREM")).toBe("SOLREM");
    expect(organismeParDefaut("PENA Métaux")).toBe("PENA Métaux");
    expect(organismeParDefaut("CDL Expertises")).toBe("");
  });
  it("réserve la saisie aux rôles autorisés", () => {
    expect(can("prestataire", "saisir_maintenance")).toBe(true);
    expect(can("pilotage", "saisir_maintenance")).toBe(true);
    expect(can("admin", "saisir_maintenance")).toBe(true);
    expect(can("lecture", "saisir_maintenance")).toBe(false);
  });
});

describe("pièces jointes", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  it("reconnaît PDF, JPEG et PNG à leur signature et à leur extension", () => {
    expect(typePiece("certificat.pdf", pdf)).toBe("application/pdf");
    expect(typePiece("photo.JPG", jpg)).toBe("image/jpeg");
    expect(typePiece("photo.png", png)).toBe("image/png");
    expect(typePiece("photo.png", pdf)).toBeNull();
    expect(typePiece("script.exe", pdf)).toBeNull();
  });
  it("refuse un fichier vide, trop lourd ou d'un autre type", () => {
    expect(controlerPiece("a.pdf", 0, pdf)).not.toBeNull();
    expect(controlerPiece("a.pdf", 6 * 1024 * 1024, pdf)).not.toBeNull();
    expect(controlerPiece("a.pdf", 1000, jpg)).not.toBeNull();
    expect(controlerPiece("a.pdf", 1000, pdf)).toBeNull();
  });
});
