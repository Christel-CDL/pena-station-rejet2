import { describe, expect, it } from "vitest";
import {
  couverturesAEssayer,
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
