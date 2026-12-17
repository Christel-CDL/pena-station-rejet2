import { describe, expect, it } from "vitest";
import {
  accesMeteoFrance,
  runsHeureParis,
  joursAvecAujourdhui,
  joursDepuis,
  mmPluie,
  runHeureParis,
  motifReponseJeton,
  nettoyerValeur,
  couverturesAEssayer,
  horizonSecondes,
  pointDeGrille,
  valeurGrib,
  couverturesDepuisCapacites,
  echeancesDuJour,
  joursPrevus,
  lireCouverture,
  pluieDuJour,
  valeurPoint,
  type Couverture,
} from "./meteofrance-regles";

const P = "TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE___";

describe("lireCouverture", () => {
  it("lit le run et la durée de cumul", () => {
    expect(lireCouverture(`${P}2026-12-16T00.00.00Z_PT6H`)).toEqual({ id: `${P}2026-12-16T00.00.00Z_PT6H`, run: "2026-12-16T00:00:00Z", cumulH: 6 });
  });
  it("cumul depuis le run sans suffixe", () => {
    expect(lireCouverture(`${P}2026-12-16T12.00.00Z`)?.cumulH).toBeNull();
  });
  it("ignore les autres paramètres", () => {
    expect(lireCouverture("TEMPERATURE__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND___2026-12-16T00.00.00Z")).toBeNull();
  });
});

describe("couverturesDepuisCapacites et couverturesAEssayer", () => {
  const xml = `<wcs:Capabilities><wcs:Contents>
    <wcs:CoverageSummary><wcs:CoverageId>${P}2026-12-15T18.00.00Z_PT6H</wcs:CoverageId></wcs:CoverageSummary>
    <wcs:CoverageSummary><wcs:CoverageId>${P}2026-12-16T00.00.00Z_PT1H</wcs:CoverageId></wcs:CoverageSummary>
    <wcs:CoverageSummary><wcs:CoverageId>${P}2026-12-16T00.00.00Z_PT6H</wcs:CoverageId></wcs:CoverageSummary>
    <wcs:CoverageSummary><wcs:CoverageId>${P}2026-12-16T00.00.00Z_PT5H</wcs:CoverageId></wcs:CoverageSummary>
    <wcs:CoverageSummary><wcs:CoverageId>TEMPERATURE__GROUND_OR_WATER_SURFACE___2026-12-16T00.00.00Z</wcs:CoverageId></wcs:CoverageSummary>
  </wcs:Contents></wcs:Capabilities>`;
  it("garde un cumul par run, le plus récent d'abord, 6 h de préférence", () => {
    const c = couverturesAEssayer(couverturesDepuisCapacites(xml));
    expect(c.map((x) => x.id)).toEqual([`${P}2026-12-16T00.00.00Z_PT6H`, `${P}2026-12-15T18.00.00Z_PT6H`]);
  });
});

describe("valeurPoint", () => {
  it("lit la valeur d'une réponse GML sur un point", () => {
    expect(valeurPoint("<gml:rangeSet><gml:DataBlock><gml:doubleOrNilReasonTupleList>1.25</gml:doubleOrNilReasonTupleList></gml:DataBlock></gml:rangeSet>")).toBe(1.25);
    expect(valeurPoint("<gml:tupleList>0 </gml:tupleList>")).toBe(0);
  });
  it("null sans valeur", () => {
    expect(valeurPoint("<ExceptionReport/>")).toBeNull();
  });
});

describe("échéances et pluie du jour", () => {
  const six: Couverture = { id: "a", run: "2026-12-16T00:00:00Z", cumulH: 6 };
  const depuisRun: Couverture = { id: "b", run: "2026-12-16T00:00:00Z", cumulH: null };
  it("J+1 à J+3", () => {
    expect(joursPrevus("2026-12-31")).toEqual(["2027-01-01", "2027-01-02", "2027-01-03"]);
  });
  it("cumul de 6 h : quatre échéances de 06 h à 24 h TU, sommées", () => {
    const e = echeancesDuJour(six, "2026-12-17")!;
    expect(e).toEqual(["2026-12-17T06:00:00Z", "2026-12-17T12:00:00Z", "2026-12-17T18:00:00Z", "2026-12-18T00:00:00Z"]);
    expect(pluieDuJour(six, e, new Map([[e[0], 1], [e[1], 0.5], [e[2], 0], [e[3], 2]]))).toBe(3.5);
  });
  it("une échéance manquante : pas de valeur supposée", () => {
    const e = echeancesDuJour(six, "2026-12-17")!;
    expect(pluieDuJour(six, e, new Map([[e[0], 1], [e[1], null]]))).toBeNull();
  });
  it("cumul depuis le run : différence entre 24 h et 0 h, 0 à l'heure du run", () => {
    const e = echeancesDuJour(depuisRun, "2026-12-17")!;
    expect(pluieDuJour(depuisRun, e, new Map([[e[0], 4], [e[1], 9]]))).toBe(5);
    const e0 = echeancesDuJour(depuisRun, "2026-12-16")!;
    expect(pluieDuJour(depuisRun, e0, new Map([[e0[1], 2]]))).toBe(2);
  });
  it("journée commencée avant le run : non décrite", () => {
    expect(echeancesDuJour({ ...six, run: "2026-12-16T12:00:00Z" }, "2026-12-16")).toBeNull();
  });
});

describe("appel WCS : échéance, point de grille, GRIB", () => {
  const six: Couverture = { id: "a", run: "2026-12-16T00:00:00Z", cumulH: 6 };
  it("échéance en secondes depuis le run", () => {
    expect(horizonSecondes(six, "2026-12-17T06:00:00Z")).toBe(30 * 3600);
  });
  it("point de grille à 0,1°", () => {
    expect(pointDeGrille(44.830667)).toBe(44.8);
    expect(pointDeGrille(-0.691333)).toBe(-0.7);
  });
  it("cumul sur 24 h préféré : un seul appel par jour", () => {
    const c = couverturesAEssayer([
      lireCouverture(`${P}2026-12-16T00.00.00Z_PT1H`)!,
      lireCouverture(`${P}2026-12-16T00.00.00Z_PT24H`)!,
      lireCouverture(`${P}2026-12-16T00.00.00Z_PT6H`)!,
    ]);
    expect(c.map((x) => x.cumulH)).toEqual([24]);
  });

  // Message GRIB2 minimal : sections 0, 5 (gabarit 5.0) et 7, puis « 7777 ».
  const grib = (R: number, E: number, D: number, bits: number, donnees: number[]) => {
    const s5 = new Uint8Array(21);
    const v5 = new DataView(s5.buffer);
    v5.setUint32(0, 21); s5[4] = 5; v5.setUint32(5, 1); v5.setUint16(9, 0); v5.setFloat32(11, R);
    v5.setUint16(15, E < 0 ? 0x8000 | -E : E); v5.setUint16(17, D < 0 ? 0x8000 | -D : D); s5[19] = bits;
    const s7 = new Uint8Array(5 + donnees.length);
    new DataView(s7.buffer).setUint32(0, s7.length); s7[4] = 7; s7.set(donnees, 5);
    const s0 = new Uint8Array(16); s0.set([71, 82, 73, 66]); s0[7] = 2;
    const fin = new Uint8Array([55, 55, 55, 55]);
    const tout = new Uint8Array(s0.length + s5.length + s7.length + 4);
    tout.set(s0); tout.set(s5, 16); tout.set(s7, 16 + s5.length); tout.set(fin, 16 + s5.length + s7.length);
    return tout;
  };
  it("valeur constante (0 bit) : R / 10^D", () => {
    expect(valeurGrib(grib(25, 0, 1, 0, []))).toBeCloseTo(2.5);
  });
  it("valeur codée sur 8 bits : (R + X × 2^E) / 10^D", () => {
    expect(valeurGrib(grib(0, -1, 0, 8, [7]))).toBeCloseTo(3.5);
  });
  it("pas un GRIB : null", () => {
    expect(valeurGrib(new TextEncoder().encode("<xml/>"))).toBeNull();
  });
});

describe("accesMeteoFrance", () => {
  it("non configuré sans variable, ou avec un seul des deux identifiants", () => {
    expect(accesMeteoFrance({})).toBeNull();
    expect(accesMeteoFrance({ METEOFRANCE_CLIENT_ID: "abc" })).toBeNull();
    expect(accesMeteoFrance({ METEOFRANCE_CLIENT_SECRET: "xyz", METEOFRANCE_API_KEY: " " })).toBeNull();
  });
  it("encode identifiant et secret en Basic id:secret, espaces collés retirés", () => {
    expect(accesMeteoFrance({ METEOFRANCE_CLIENT_ID: " abc\n", METEOFRANCE_CLIENT_SECRET: "xyz " })).toEqual({ applicationId: "YWJjOnh5eg==" });
  });
  it("préfère l'Application ID, puis le couple, puis la clé API", () => {
    const tout = { METEOFRANCE_APPLICATION_ID: "eDp5", METEOFRANCE_CLIENT_ID: "a", METEOFRANCE_CLIENT_SECRET: "b", METEOFRANCE_API_KEY: "k" };
    expect(accesMeteoFrance(tout)).toEqual({ applicationId: "eDp5" });
    expect(accesMeteoFrance({ ...tout, METEOFRANCE_APPLICATION_ID: "" })).toEqual({ applicationId: "YTpi" });
    expect(accesMeteoFrance({ METEOFRANCE_API_KEY: "k.1" })).toEqual({ cle: "k.1" });
  });
});

describe("nettoyerValeur et valeurs mal copiées", () => {
  const basic = "dGVzdDp0ZXN0"; // « test:test »
  it("retire guillemets, mot Basic, en-tête et espaces recopiés avec la valeur", () => {
    for (const brut of [`${basic}"`, `"${basic}"`, `Basic ${basic}`, `Basic${basic}`, `Authorization: Basic ${basic}"`, `-H "Authorization: Basic ${basic}"`, ` ${basic}\n`, `'${basic}'`]) {
      expect(nettoyerValeur(brut)).toBe(basic);
    }
    expect(nettoyerValeur("YWJjOnh5eg==")).toBe("YWJjOnh5eg==");
    expect(nettoyerValeur(undefined)).toBe("");
  });
  it("accepte la valeur nettoyée comme identifiant d'application", () => {
    expect(accesMeteoFrance({ METEOFRANCE_APPLICATION_ID: `Basic ${basic}"` })).toEqual({ applicationId: basic });
  });
  it("reconnaît une clé API (JWT) collée dans METEOFRANCE_APPLICATION_ID", () => {
    expect(accesMeteoFrance({ METEOFRANCE_APPLICATION_ID: "eyJhbGciOi.eyJzdWIi.abc_-1" })).toEqual({ cle: "eyJhbGciOi.eyJzdWIi.abc_-1" });
  });
  it("signale une valeur mal formée sans jamais la reprendre", () => {
    const r1 = accesMeteoFrance({ METEOFRANCE_APPLICATION_ID: "abc$%secret" });
    expect(r1).toHaveProperty("malForme");
    expect(JSON.stringify(r1)).not.toContain("secret");
    const r2 = accesMeteoFrance({ METEOFRANCE_APPLICATION_ID: "QUJDREVG" }); // « ABCDEF », sans « : »
    expect((r2 as { malForme: string }).malForme).toMatch(/identifiant et le secret/);
  });
});

describe("motifReponseJeton", () => {
  it("reconnaît la page « Request Rejected » du pare-feu sans reprendre son contenu", () => {
    const page = "<html><head><title>Request Rejected</title></head><body>Your support ID is: 123456789</body></html>";
    const m = motifReponseJeton(200, "text/html; charset=utf-8", page);
    expect(m).toMatch(/pare-feu de Météo-France/);
    expect(m).not.toContain("123456789");
  });
  it("décrit toute autre réponse non JSON par son statut et son type", () => {
    expect(motifReponseJeton(200, "text/html", "<html><head><title>Accueil</title>")).toBe("réponse inattendue du service de jeton (HTTP 200, text/html)");
  });
});

describe("affichage de la prévision", () => {
  it("arrondit la pluie au dixième de mm", () => {
    expect([6.33, 22.3, 8.73, 37.36, 0].map(mmPluie)).toEqual(["6,3", "22,3", "8,7", "37,4", "0"]);
  });
  it("donne l'heure du run en heure de Paris (hiver et été)", () => {
    expect(runHeureParis("2026-12-17T00:00:00Z")).toBe("17/12 à 1 h");
    expect(runHeureParis("2026-07-01T18:00:00Z")).toBe("01/07 à 20 h");
    expect(runHeureParis("2026-12-17T23:00:00Z")).toBe("18/12 à 0 h");
  });
});

describe("journées affichées", () => {
  it("journée en cours puis J+1 à J+3", () => {
    expect(joursAvecAujourdhui("2026-12-31")).toEqual(["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });
  it("n journées consécutives à partir d'une date", () => {
    expect(joursDepuis("2026-12-18", 3)).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
  });
});

describe("runsHeureParis", () => {
  it("regroupe les heures d'un même jour", () => {
    expect(runsHeureParis(["2026-12-17T00:00:00Z"])).toBe("17/12 à 1 h");
    expect(runsHeureParis(["2026-12-17T00:00:00Z", "2026-12-17T12:00:00Z"])).toBe("17/12 à 1 h et 13 h");
    expect(runsHeureParis(["2026-12-16T18:00:00Z", "2026-12-17T00:00:00Z"])).toBe("16/12 à 19 h et 17/12 à 1 h");
  });
});
