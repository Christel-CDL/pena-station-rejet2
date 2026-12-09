import { describe, expect, it } from "vitest";
import { alerteHydrocarbures, alertesSaisie, destinatairesAlertes, etatDecanteur, evenementVidange, texteAlerte } from "./alertes";
import type { Saisie } from "./saisie-regles";
import type { Utilisateur } from "./airtable/utilisateurs-regles";
import type { Mesure } from "./conformite/regles";

const s = (mesures: Saisie["mesures"] = {}, etat: Saisie["etat"] = "Rejet ouvert"): Saisie => ({
  date: "2026-12-10", heure: "09:30", etat, passageId: "a", motifImprevu: null, mesures,
  echantillons: false, refEchantillons: "", observations: "", panne: false, intervenantId: null,
});
const seuils = { seuilBouesCm: 40, seuilHcSeparateurCm: 5 };

describe("alertes d'une saisie terrain", () => {
  it("rien pour des valeurs normales", () => {
    expect(alertesSaisie(s({ phSortie: 7, bouesDecanteur: 20, hcSeparateur: 1 }), seuils)).toEqual([]);
  });
  it("pH de sortie hors plage", () => {
    expect(alertesSaisie(s({ phSortie: 9.1 }), seuils).map((a) => a.code)).toEqual(["ph"]);
    expect(alertesSaisie(s({ phSortie: 5.5 }), seuils)).toEqual([]);
  });
  it("boues et hydrocarbures au seuil ou au-delà", () => {
    const a = alertesSaisie(s({ bouesDecanteur: 40, hcSeparateur: 6 }), seuils);
    expect(a.map((x) => x.code)).toEqual(["boues", "separateur"]);
    expect(a[0].detail).toContain("40 cm");
  });
  it("seuil à renseigner : aucune alerte supposée", () => {
    expect(alertesSaisie(s({ bouesDecanteur: 500 }), { seuilBouesCm: null, seuilHcSeparateurCm: null })).toEqual([]);
  });
  it("une seule demande de vidange au journal, type Vidange, ouverte", () => {
    const a = alertesSaisie(s({ bouesDecanteur: 50, hcSeparateur: 6 }), seuils);
    const ev = evenementVidange(s(), a, "PENA Métaux");
    expect(ev).toMatchObject({ type: "Vidange", statut: "Ouvert", presenceSolrem: false });
    expect(ev?.titre).toContain("SANEO");
    expect(evenementVidange(s(), alertesSaisie(s({ phSortie: 4 }), seuils), null)).toBeNull();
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

describe("hausse des hydrocarbures", () => {
  const m = (valeur: number | null, inferieurLQ = false, lq: number | null = null): Mesure => ({ valeur, inferieurLQ, lq, unite: "mg/L", valeurRapportee: "" });
  it("hausse d'au moins × 1,5 entre deux valeurs quantifiées", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(0.2) }, { date: "2026-11-25", mesure: m(0.3) }], 10)?.code).toBe("hydrocarbures");
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(0.2) }, { date: "2026-11-25", mesure: m(0.29) }], 10)).toBeNull();
  });
  it("apparition après une analyse < LQ, comparée à la LQ (jamais à 0)", () => {
    const a = alerteHydrocarbures([{ date: "2026-11-19", mesure: m(null, true, 0.1) }, { date: "2026-11-25", mesure: m(0.5) }], 10);
    expect(a?.detail).toContain("< LQ");
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(null, true, 0.1) }, { date: "2026-11-25", mesure: m(0.12) }], 10)).toBeNull();
  });
  it("dernière valeur < LQ : rien", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-19", mesure: m(3) }, { date: "2026-11-25", mesure: m(null, true, 0.1) }], 10)).toBeNull();
  });
  it("au moins 50 % de la VLE, même sans hausse", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(5) }], 10)?.detail).toContain("50 %");
  });
  it("ordre chronologique respecté quel que soit l'ordre fourni", () => {
    expect(alerteHydrocarbures([{ date: "2026-11-25", mesure: m(0.2) }, { date: "2026-11-19", mesure: m(0.6) }], 10)).toBeNull();
  });
});

describe("état du décanteur", () => {
  it("dernier relevé renseigné de chaque mesure", () => {
    const e = etatDecanteur(
      [
        { date: "2026-12-08", heure: "09:00", bouesDecanteur: 45, hcSeparateur: 2 },
        { date: "2026-12-09", heure: "09:00", bouesDecanteur: 30, hcSeparateur: null },
      ],
      seuils,
    );
    expect(e.boues).toMatchObject({ valeur: 30, atteint: false, date: "2026-12-09" });
    expect(e.separateur).toMatchObject({ valeur: 2, atteint: false, date: "2026-12-08" });
  });
});

describe("texte de l'e-mail", () => {
  it("sujet et lien", () => {
    const t = texteAlerte(alertesSaisie(s({ phSortie: 9 }), seuils), "https://exemple.test/exploitation");
    expect(t.sujet).toContain("pH");
    expect(t.texte).toContain("https://exemple.test/exploitation");
  });
});
