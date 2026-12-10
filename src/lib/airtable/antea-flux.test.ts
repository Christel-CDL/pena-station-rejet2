import { describe, expect, it } from "vitest";
import { completerFluxAntea, type SeuilEnregistre } from "./mesures-regles";

const s = (referentiel: SeuilEnregistre["referentiel"], concMax: number | null, extra: Partial<SeuilEnregistre["seuil"]> = {}): SeuilEnregistre => ({
  parametreId: "cu", referentiel,
  seuil: { concMax, concMin: null, fluxMax: null, unite: "", source: "", statut: "", ...extra },
});

describe("VLE flux de la proposition Antea vA (32 m³/h, décision du 10/12/2026)", () => {
  it("concentration × 32 m³/h × 24 h, en g/j", () => {
    const [cu] = completerFluxAntea([s("Proposition Antea vA", 0.06)]);
    expect(cu.seuil.fluxMax).toBeCloseTo(46.08, 5);
    expect(cu.seuil.source).toContain("32 m³/h × 24 h");
  });
  it("débit de calcul paramétrable", () => {
    expect(completerFluxAntea([s("Proposition Antea vA", 0.06)], 32.7)[0].seuil.fluxMax).toBeCloseTo(47.09, 2);
  });
  it("ni pH (plage, autre unité), ni VLE flux déjà renseignée, ni référentiel de l'AP", () => {
    const ph = s("Proposition Antea vA", 8.5, { concMin: 5.5, unite: "unité pH" });
    const deja = s("Proposition Antea vA", 0.06, { fluxMax: 40 });
    const ap = s("VLE au 01/01/2027", 0.011);
    const r = completerFluxAntea([ph, deja, ap]);
    expect(r.map((x) => x.seuil.fluxMax)).toEqual([null, 40, null]);
  });
});
