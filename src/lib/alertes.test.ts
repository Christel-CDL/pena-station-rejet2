import { describe, expect, it } from "vitest";
import { alerteHydrocarbures, alertesSaisie, destinatairesAlertes, etatDecanteur, evenementVidange, texteAlerte } from "./alertes";
import type { Saisie } from "./saisie-regles";
import type { Utilisateur } from "./airtable/utilisateurs-regles";
import type { Mesure } from "./conformite/regles";

type V = Saisie["voyants"];
const s = (mesures: Saisie["mesures"] = {}, voyants: Partial<V> = {}, etat: Saisie["etat"] = "Rejet ouvert"): Saisie => ({
  date: "2026-12-10", heure: "09:30", etat, passageId: "a", motifImprevu: null, mesures,
  voyants: { voyantBoues: null, voyantHc: null, ...voyants },
  echantillons: false, refEchantillons: "", observations: "", panne: false, actions: [], compteRendu: "RAS", intervenantId: null,
});

describe("alertes d'une saisie terrain", () => {
  it("rien pour des valeurs normales et des voyants verts", () => {
    expect(alertesSaisie(s({ phSortie: 7 }, { voyantBoues: "Vert", voyantHc: "Vert" }))).toEqual([]);
  });
  it("pH de sortie hors plage", () => {
    expect(alertesSaisie(s({ phSortie: 9.1 })).map((a) => a.code)).toEqual(["ph"]);
    expect(alertesSaisie(s({ phSortie: 5.5 }))).toEqual([]);
  });
  it("voyant boues ou hydrocarbures au rouge : entretien à demander", () => {
    const a = alertesSaisie(s({}, { voyantBoues: "Rouge", voyantHc: "Rouge" }));
    expect(a.map((x) => x.code)).toEqual(["boues", "separateur"]);
    expect(a[0].detail).toContain("sonde hors d'eau");
    expect(a[0].detail).not.toMatch(/cm|seuil/);
  });
  it("voyant non relevé : aucune alerte supposée", () => {
    expect(alertesSaisie(s())).toEqual([]);
  });
  it("une seule demande d'entretien au journal, type Vidange, ouverte", () => {
    const a = alertesSaisie(s({}, { voyantBoues: "Rouge", voyantHc: "Rouge" }));
    const ev = evenementVidange(s(), a, "PENA Métaux");
    expect(ev).toMatchObject({ type: "Vidange", statut: "Ouvert", presenceSolrem: false });
    expect(ev?.titre).toContain("SANEO");
    expect(evenementVidange(s(), alertesSaisie(s({ phSortie: 4 })), null)).toBeNull();
  });
});

describe("destinataires", () => {
  const u = (role: Utilisateur["role"], actif = true, finAcces: string | null = null, email = `${role}@exemple.test`): Utilisateur => ({
    id: role, nom: "", email, organisation: "", role, actif, finAcces,
  });
  it("administratrice et pilotage actifs seulement, sans doublon", () => {
    const liste = [u("admin"), u("pilotage"), u("prestataire"), u("lecture"), u("pilotage", false, null, "x@exemple.test"), u("pilotage", true, "2026-01-01", "y@exemple.test"), u("admin")];
    expect(destinatairesAlertes(liste, new Date("2026-12-10T10:00:00Z"))).toEqual(["admin@exemple.test", "pilotage@exemple.test"]);
  });
});

describe("hydrocarbures à 70 % de la VLE", () => {
  const m = (valeur: number | null, inferieurLQ = false, lq: number | null = null): Mesure => ({ valeur, inferieurLQ, lq, unite: "mg/L", valeurRapportee: "" });
  it("alerte à 70 % de la VLE ou plus, sur la dernière analyse", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(7) }], 10)?.detail).toContain("70 %");
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(6.9) }], 10)).toBeNull();
  });
  it("une hausse sous 70 % ne déclenche rien", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(0.2) }, { date: "2026-11-25", mesure: m(3) }], 10)).toBeNull();
  });
  it("dernière valeur < LQ ou sans VLE : rien", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(9) }, { date: "2026-11-25", mesure: m(null, true, 0.1) }], 10)).toBeNull();
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(9) }], null)).toBeNull();
  });
  it("ordre chronologique respecté quel que soit l'ordre fourni", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(0.2) }, { date: "2026-11-19", mesure: m(9) }], 10)).toBeNull();
  });
});

describe("état du décanteur", () => {
  it("dernier état relevé de chaque voyant, les « non relevé » ignorés", () => {
    const e = etatDecanteur([
      { date: "2026-12-09", heure: "09:00", voyantBoues: "Vert", voyantHc: null },
      { date: "2026-12-08", heure: "09:00", voyantBoues: "Rouge", voyantHc: "Vert" },
    ]);
    expect(e.boues).toEqual({ date: "2026-12-09", heure: "09:00", etat: "Vert" });
    expect(e.separateur).toEqual({ date: "2026-12-08", heure: "09:00", etat: "Vert" });
    expect(etatDecanteur([]).boues).toBeNull();
  });
});

describe("texte de l'e-mail", () => {
  it("sujet et lien", () => {
    const t = texteAlerte(alertesSaisie(s({ phSortie: 9 })), "https://exemple.test/exploitation");
    expect(t.sujet).toContain("pH");
    expect(t.texte).toContain("https://exemple.test/exploitation");
  });
});
