// Métaux totaux du rejet 2 (demande de Christel Lacome du 09/12/2026) : Pb + Cu + Cr + Ni + Zn + Sn + Cd + Hg + Fe + Al.
// VLE 15 mg/L (AP du 23/01/2023, tableau des VLE du rejet 2, ligne « Métaux totaux » ; docs/reglementation.md).
// L'AP fixe aussi 15 mg/L pour une seconde somme, Mn + Fe + Co + Ni + Cu + Zn + Ag + Pb (cobalt, argent et fer
// créés comme paramètres le 09/12/2026).
// Module pur, testé. Règles :
// - une valeur < LQ n'est jamais comptée 0 : elle est comptée à sa LQ et la somme devient un majorant (« < X ») ;
// - un composant non analysé ce jour-là n'est pas supposé : la somme est dite partielle et ses manques sont listés.
import type { Parametre } from "@/lib/airtable/mesures-regles";
import type { Mesure, Referentiel, Seuil } from "@/lib/conformite/regles";

/** Composants, tels que nommés dans la table PARAMÈTRES (Fe et Al sont rendus ensemble par le laboratoire). */
export const COMPOSANTS_METAUX_TOTAUX = ["Plomb", "Cuivre", "Chrome total", "Nickel", "Zinc", "Étain", "Cadmium", "Mercure", "Fer + Aluminium"] as const;

/** Seconde somme de l'AP : Mn + Fe + Co + Ni + Cu + Zn + Ag + Pb. */
export const COMPOSANTS_METAUX_TOTAUX_2 = ["Manganèse", "Fer", "Cobalt", "Nickel", "Cuivre", "Zinc", "Argent", "Plomb"] as const;

const SYMBOLES: Record<string, string> = {
  Plomb: "Pb", Cuivre: "Cu", "Chrome total": "Cr", Nickel: "Ni", Zinc: "Zn", "Étain": "Sn", Cadmium: "Cd", Mercure: "Hg", "Fer + Aluminium": "Fe + Al",
  "Manganèse": "Mn", Fer: "Fe", Cobalt: "Co", Argent: "Ag",
};
export const symboleComposant = (nom: string) => SYMBOLES[nom] ?? nom;

/** Paramètre calculé (pas d'enregistrement Airtable). */
export const PARAMETRE_METAUX_TOTAUX: Parametre = {
  id: "metaux-totaux",
  nom: "Métaux totaux",
  symbole: "Pb+Cu+Cr+Ni+Zn+Sn+Cd+Hg+Fe+Al",
  unite: "mg/L",
  famille: "Somme",
  suiviArrete: true,
};

/** Seconde somme, calculée elle aussi (pas d'enregistrement Airtable). */
export const PARAMETRE_METAUX_TOTAUX_2: Parametre = {
  id: "metaux-totaux-2",
  nom: "Métaux totaux, 2ᵉ somme",
  symbole: "Mn+Fe+Co+Ni+Cu+Zn+Ag+Pb",
  unite: "mg/L",
  famille: "Somme",
  suiviArrete: true,
};

export const estSommeMetaux = (id: string) => id === PARAMETRE_METAUX_TOTAUX.id || id === PARAMETRE_METAUX_TOTAUX_2.id;

const SOURCE_VLE = "AP du 23/01/2023, VLE du rejet 2 (métaux totaux)";

/** VLE en concentration : 15 mg/L en vigueur et au 01/01/2027 ; pas de valeur dans la proposition Antea vA. */
export function seuilMetauxTotaux(referentiel: Referentiel): Seuil | null {
  if (referentiel === "Proposition Antea vA") return null;
  return { concMax: 15, concMin: null, fluxMax: null, unite: "mg/L", source: SOURCE_VLE, statut: "En vigueur" };
}

export type SommeMetaux = { mesure: Mesure; manquants: string[] };

/**
 * Somme des composants analysés (mesures déjà en mg/L). null si aucun composant n'est analysé,
 * ou si un composant < LQ n'a pas de LQ (somme non interprétable).
 */
export function sommeMetauxTotaux(
  mesures: Map<string, Mesure>,
  composants: readonly string[] = COMPOSANTS_METAUX_TOTAUX,
): SommeMetaux | null {
  let total = 0;
  let majorant = false;
  let presents = 0;
  const manquants: string[] = [];
  for (const nom of composants) {
    const m = mesures.get(nom);
    if (!m || (m.valeur === null && !m.inferieurLQ)) {
      manquants.push(symboleComposant(nom));
      continue;
    }
    presents++;
    if (m.inferieurLQ) {
      if (m.lq === null) return null;
      total += m.lq;
      majorant = true;
    } else {
      total += m.valeur as number;
    }
  }
  if (presents === 0) return null;
  const arrondi = Math.round(total * 1e6) / 1e6;
  return {
    mesure: {
      valeur: majorant ? null : arrondi,
      inferieurLQ: majorant,
      lq: majorant ? arrondi : null,
      unite: "mg/L",
      valeurRapportee: `${majorant ? "< " : ""}${arrondi}`,
    },
    manquants,
  };
}
