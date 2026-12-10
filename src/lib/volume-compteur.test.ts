import { describe, expect, it } from "vitest";
import { methodeVolume, volumeCompteur, type RepereCompteur } from "./volume-compteur";
import { volumeDuJour } from "./conformite/regles";

// Relevés SOLREM de la mise en route (tableau SRM 2604128, heures confirmées le 10/12/2026).
const r = (date: string, heure: string, index: number, debit: number | null): RepereCompteur => ({ date, heure, index, debit });
const RELEVES = [
  r("2026-11-17", "10:09", 20, 10),
  r("2026-11-18", "09:30", 220, 10),
  r("2026-11-18", "13:30", 280, 15),
  r("2026-11-19", "09:00", 310, 15),
  r("2026-11-23", "10:51", 362, 20),
];

describe("volume du jour au compteur", () => {
  it("19/11 : 30 m³ en 19 h 30, ramenés à 24 h (et non 15 m³/h × 24 h = 360 m³)", () => {
    const v = volumeCompteur(RELEVES, "2026-11-19", 15)!;
    expect(v.ecartM3).toBe(30);
    expect(v.heures).toBeCloseTo(19.5, 5);
    expect(v.m3).toBeCloseTo(36.92, 2);
    expect(v.majorant).toBe(false);
    expect(v.debut).toEqual({ date: "2026-11-18", heure: "13:30" });
  });

  it("18/11 : le relevé au même débit que le prélèvement ferme la période", () => {
    expect(volumeCompteur(RELEVES, "2026-11-18", 10)).toMatchObject({ ecartM3: 200, debut: { heure: "10:09" }, fin: { heure: "09:30" } });
    expect(volumeCompteur(RELEVES, "2026-11-18", 15)).toMatchObject({ ecartM3: 60, heures: 4, m3: 360 });
    // Débit inconnu ou sans relevé au même débit : premier relevé du jour.
    expect(volumeCompteur(RELEVES, "2026-11-18", null)?.fin.heure).toBe("09:30");
  });

  it("relevés espacés de plus de 24 h : tout l'écart est attribué au jour (majorant)", () => {
    expect(volumeCompteur(RELEVES, "2026-11-23", 20)).toMatchObject({ ecartM3: 52, m3: 52, majorant: true });
  });

  it("rien sans relevé du jour, sans relevé précédent, sans heure ou si l'index recule", () => {
    expect(volumeCompteur(RELEVES, "2026-11-20", 15)).toBeNull();
    expect(volumeCompteur(RELEVES, "2026-11-17", 10)).toBeNull();
    expect(volumeCompteur([r("2026-11-17", "", 20, 10), r("2026-11-18", "09:30", 220, 10)], "2026-11-18", 10)).toBeNull();
    expect(volumeCompteur([r("2026-11-17", "10:00", 500, 10), r("2026-11-18", "09:30", 20, 10)], "2026-11-18", 10)).toBeNull();
  });

  it("priorité : mesure 24 h, puis compteur, puis débit × 24 h ; méthode expliquée", () => {
    const c = volumeCompteur(RELEVES, "2026-11-19", 15);
    expect(volumeDuJour(47.91, 15, c)).toEqual({ m3: 47.91, methode: "mesure_24h" });
    const v = volumeDuJour(null, 15, c)!;
    expect(v.methode).toBe("compteur");
    expect(methodeVolume(v, 15)).toBe("30 m³ au compteur du 18/11 13:30 au 19/11 09:00 (19,5 h), ramenés à 24 h");
    expect(methodeVolume(volumeDuJour(null, 20, volumeCompteur(RELEVES, "2026-11-23", 20))!, 20)).toContain("majorant");
    expect(volumeDuJour(null, 15, null)).toEqual({ m3: 360, methode: "debit_x_24h" });
  });
});

describe("débit instantané × 24 h", () => {
  it("est présenté comme un majorant (pompe pouvant être arrêtée entre deux visites)", () => {
    const v = volumeDuJour(null, 25, null)!;
    expect(v.m3).toBe(600);
    expect(methodeVolume(v, 25)).toBe("débit instantané 25 m³/h × 24 h, pompe supposée en marche toute la journée (majorant), faute de relevés de compteur");
  });
});
