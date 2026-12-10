// Lecture automatique d'un rapport d'analyse PDF (demande du 10/12/2026) : les rapports Eurofins et LPL sont des PDF
// texte (pas des scans) ; le texte est extrait ligne par ligne (`src/lib/lecture-pdf.ts`), puis lu ici.
// Module pur (testé) : il ne fait que proposer. Tout est vérifiable et modifiable dans le formulaire, et le prélèvement
// reste « à valider » par l'administratrice. Aucun nom de personne n'est repris du rapport.

export type Reserve = "▲" | "#";

export type ValeurExtraite = {
  symbole: string; // symbole du paramètre dans l'app (PARAMETRES.SYMBOLE)
  libelle: string; // libellé du laboratoire
  texte: string; // valeur telle que rapportée, virgule décimale (« 31,6 », « <0,40 »)
  unite: string; // unité normalisée (« µg/L », « mg/L », « µS/cm », « unité pH », « m³/j »)
  reserves: Reserve[]; // ▲ accréditation retirée, # délai d'analyse dépassé
};

export type EchantillonExtrait = {
  numero: string; // n° d'échantillon du laboratoire (« 001 ») ou n° de dossier LPL
  reference: string; // référence de l'échantillon chez le laboratoire (sert à deviner le point ; ni affichée ni enregistrée)
  date: string | null; // AAAA-MM-JJ
  heure: string | null; // HH:MM
  point: string | null; // point de prélèvement de l'app
  debitM3h: number | null;
  volume24h: number | null;
  type: "Moyen 24 h" | "Ponctuel" | null;
  valeurs: ValeurExtraite[];
  observations: string[];
};

export type LectureRapport = {
  laboratoire: string;
  numeroRapport: string;
  cadre: string | null;
  echantillons: EchantillonExtrait[];
  nonRepris: string[]; // paramètres du rapport absents de la liste de l'app
  avertissements: string[];
};

const POINT_DECANTEUR = "Sortie décanteur (avant unité de finition)";
const POINT_BRUTES = "Bassin (eaux brutes)";
const POINT_TRAITEES = "Sortie résine (eaux traitées)";

/** Libellés des laboratoires → symbole du paramètre dans l'app. L'ordre compte (Chrome VI avant Chrome). */
const CORRESPONDANCES: [RegExp, string][] = [
  [/^ph\b/, "pH"],
  [/^conductivit/, "Cond."],
  [/mati[eè]res? en suspension|^mes\b/, "MES"],
  [/^st-dco\b|^dco\b|demande chimique en oxyg/, "DCO"],
  [/^dbo ?5\b|demande biochimique/, "DBO5"],
  [/^cot\b|carbone organique total/, "COT"],
  [/indice hydrocarbure|hydrocarbures totaux|c10 ?- ?c40/, "HCT"],
  [/^azote global/, "NGL"],
  [/^phosphore total/, "Pt"],
  [/^cyanures? libres?/, "CN"],
  [/fluorure/, "F-"],
  [/^indice ph[eé]nol/, "Phénols"],
  [/\baox\b|organo-?halog[eé]n[eé]s adsorbables/, "AOX"],
  [/^chrome (vi|hexavalent)/, "Cr VI"],
  [/^chrome\b/, "Cr"],
  [/^cadmium/, "Cd"],
  [/^cuivre/, "Cu"],
  [/^nickel/, "Ni"],
  [/^plomb/, "Pb"],
  [/^zinc/, "Zn"],
  [/^mercure/, "Hg"],
  [/^arsenic/, "As"],
  [/^mangan[eè]se/, "Mn"],
  [/^fer\b(?!\s*\+)/, "Fe"],
  [/^cobalt/, "Co"],
  [/^argent/, "Ag"],
  [/^[eé]tain/, "Sn"],
  [/^benzo\(a\)pyr[eè]ne/, "BaP"],
  [/^anthrac[eè]ne/, "Anthracène"],
  [/^dichlorom[eé]thane/, "DCM"],
  [/\bpfos\b|perfluorooctane ?sulfon/, "PFOS"],
  [/\bpfoa\b|perfluorooctano/, "PFOA"],
  [/^tributyl[eé]tain/, "TBT"],
];

/** Symbole de l'app pour un libellé de laboratoire, ou null. */
export function symboleDuLibelle(libelle: string): string | null {
  const l = nettoyerLibelle(libelle).toLowerCase();
  for (const [motif, symbole] of CORRESPONDANCES) if (motif.test(l)) return symbole;
  return null;
}

function nettoyerLibelle(libelle: string): string {
  return libelle.replace(/^\([^)]*\)\s*/, "").replace(/[»«:]/g, "").replace(/\s+/g, " ").trim();
}

/** Unité normalisée, ou null si la cellule n'est pas une unité. */
export function uniteNormalisee(cellule: string): string | null {
  const c = cellule.replace(/μ/g, "µ").replace(/\s+/g, " ").trim().toLowerCase();
  if (/^µg\/l$/.test(c)) return "µg/L";
  if (/^mg( (o2|n|p|cn|f))?\/l$/.test(c)) return "mg/L";
  if (/^µs\/cm$/.test(c)) return "µS/cm";
  if (/^unité ph$/.test(c)) return "unité pH";
  if (/^m3\/j$|^m³\/j$/.test(c)) return "m³/j";
  if (/^°c$/.test(c)) return "°C";
  return null;
}

const UNITES_CONCENTRATION = new Set(["µg/L", "mg/L"]);

/** Date « 02/12/2026 » → « 2026-12-02 ». */
function dateIso(jjmmaaaa: string): string {
  const [j, m, a] = jjmmaaaa.split("/");
  return `${a}-${m}-${j}`;
}

const virgule = (s: string) => s.replace(".", ",");

/** Valeurs d'une suite de cellules : « ▲ », « # 7.1 », « * 7.3 », « <0.40 », « < 10 ». */
function valeursDesCellules(cellules: string[]): { texte: string; reserves: Reserve[] }[] {
  const sortie: { texte: string; reserves: Reserve[] }[] = [];
  const motif = /((?:[▲#*]\s*)*)(<\s*)?(\d+(?:[.,]\d+)?)/g;
  for (const m of cellules.join(" ").matchAll(motif)) {
    const marques = m[1] ?? "";
    const reserves: Reserve[] = [];
    if (marques.includes("▲")) reserves.push("▲");
    if (marques.includes("#")) reserves.push("#");
    sortie.push({ texte: `${m[2] ? "<" : ""}${virgule(m[3])}`, reserves });
  }
  return sortie;
}

/** Lit les lignes d'un rapport (cellules séparées par « | »). Null si le laboratoire n'est pas reconnu. */
export function lireRapport(lignes: string[]): LectureRapport | null {
  const texte = lignes.join("\n");
  if (/EUROFINS/i.test(texte)) return lireEurofins(lignes, texte);
  if (/LAGOR|\bLPL\b/.test(texte) && /N° de Dossier/.test(texte)) return lireLpl(lignes, texte);
  return null;
}

const cellulesDe = (ligne: string) => ligne.split("|").map((c) => c.trim()).filter(Boolean);

function lireEurofins(lignes: string[], texte: string): LectureRapport {
  const avertissements: string[] = [];
  const numeroRapport = texte.match(/Dossier N°\s*:\s*(\S+)/)?.[1] ?? "";
  if (!numeroRapport) avertissements.push("N° de dossier Eurofins non trouvé.");

  // Échantillons : annexe de traçabilité (« 001 | référence | 02/12/2026 14:00:00 | … »), sinon liste de la page 1.
  const echantillons = new Map<string, EchantillonExtrait>();
  const nouveau = (numero: string, reference: string): EchantillonExtrait => ({
    numero, reference, date: null, heure: null, point: null, debitM3h: null, volume24h: null, type: "Ponctuel", valeurs: [], observations: [],
  });
  for (const l of lignes) {
    const c = cellulesDe(l);
    const trace = /^(\d{3})$/.test(c[0] ?? "") && c[2]?.match(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})/);
    if (trace) {
      const e = echantillons.get(c[0]) ?? nouveau(c[0], c[1]);
      e.reference = c[1];
      e.date = dateIso(trace[1]);
      e.heure = trace[2];
      echantillons.set(c[0], e);
    } else if (/^(\d{3})$/.test(c[0] ?? "") && /eau|ec\b/i.test(c[1] ?? "") && c.length >= 3 && !echantillons.has(c[0])) {
      echantillons.set(c[0], nouveau(c[0], c[c.length - 1]));
    }
  }
  const dates = lignes.find((l) => l.startsWith("Date de prélèvement"));
  const ordre = [...echantillons.keys()].sort();
  if (dates) {
    const ds = [...dates.matchAll(/(\d{2}\/\d{2}\/\d{4})/g)].map((m) => dateIso(m[1]));
    ordre.forEach((n, i) => {
      const e = echantillons.get(n)!;
      if (!e.date && ds[i]) e.date = ds[i];
    });
  }

  // Résultats : entre l'en-tête « N° Echantillon | 001 | 002 » et « Observations » (l'annexe technique répète
  // les paramètres avec leurs LQ : elle n'est pas lue).
  const nonRepris = new Set<string>();
  let colonnes: string[] = [];
  let dansResultats = false;
  for (const l of lignes) {
    const c = cellulesDe(l);
    if (c[0]?.startsWith("N° Echantillon")) {
      colonnes = c.slice(1).filter((x) => /^\d{3}$/.test(x));
      dansResultats = colonnes.length > 0;
      continue;
    }
    if (/^(Observations|Annexe)/.test(c[0] ?? "") || /^Page \d+\/\d+/.test(c[0] ?? "")) dansResultats = false;
    if (!dansResultats || c.length < 2) continue;
    const debut = /^LS\w+\s*:?$/.test(c[0]) ? 1 : 0;
    const libelle = c[debut];
    if (!libelle || /^(Date|Température|Matrice|Référence)/i.test(libelle)) continue;
    const reste = c.slice(debut + 1);
    const iUnite = reste.findIndex((x) => uniteNormalisee(x) !== null);
    let unite = iUnite >= 0 ? uniteNormalisee(reste[iUnite])! : null;
    const valeurs = valeursDesCellules(iUnite >= 0 ? reste.slice(iUnite + 1) : reste);
    if (valeurs.length === 0) continue;
    const symbole = symboleDuLibelle(libelle);
    if (symbole === "pH" && !unite) unite = "unité pH";
    if (!symbole) {
      if (unite && UNITES_CONCENTRATION.has(unite)) nonRepris.add(nettoyerLibelle(libelle));
      continue;
    }
    if (valeurs.length !== colonnes.length) {
      avertissements.push(`${nettoyerLibelle(libelle)} : ${valeurs.length} valeur(s) lue(s) pour ${colonnes.length} échantillon(s), à vérifier.`);
    }
    colonnes.forEach((n, i) => {
      const v = valeurs[i];
      const e = echantillons.get(n);
      if (!v || !e || e.valeurs.some((x) => x.symbole === symbole)) return;
      e.valeurs.push({ symbole, libelle: nettoyerLibelle(libelle), texte: v.texte, unite: unite ?? "", reserves: v.reserves });
    });
  }

  const commande = texte.match(/Nom Commande\s*:\s*(.+)/)?.[1] ?? "";
  const temperature = /température relevée à réception[\s\S]{0,80}n'est pas remplie/i.test(texte);
  const reserves = { "▲": /accréditation a été retirée/i.test(texte), "#": /délais de mise en analyse sont supérieurs/i.test(texte) };
  for (const e of echantillons.values()) {
    const ref = `${e.reference} ${commande}`;
    e.point = /eaux? brutes?|entr[ée]e/i.test(e.reference) ? POINT_BRUTES : /sortie d[ée]canteur/i.test(e.reference) ? POINT_DECANTEUR : POINT_TRAITEES;
    const debit = (/eaux? brutes?/i.test(e.reference) ? commande : ref).match(/(\d+(?:[.,]\d+)?)\s*m(?:³|3)\s*\/\s*h/i)?.[1];
    if (debit) e.debitM3h = Number(debit.replace(",", "."));
    if (temperature) e.observations.push("Température des échantillons à réception non conforme (observation du laboratoire).");
    const symboles = (r: Reserve) => e.valeurs.filter((v) => v.reserves.includes(r)).map((v) => v.symbole);
    if (reserves["▲"] && symboles("▲").length) e.observations.push(`▲ accréditation retirée : ${symboles("▲").join(", ")}.`);
    if (reserves["#"] && symboles("#").length) e.observations.push(`# délai de mise en analyse dépassé : ${symboles("#").join(", ")}.`);
    if (!e.date) avertissements.push(`Échantillon ${e.numero} : date de prélèvement non trouvée.`);
  }
  // La date de la commande est parfois erronée (« 02/11/2026 » pour un prélèvement du 02/12/2026) : on retient la date de prélèvement.
  const dateCommande = commande.match(/(\d{2}\/\d{2}\/\d{4})/)?.[1];
  const premiere = ordre.map((n) => echantillons.get(n)!.date).find(Boolean);
  if (dateCommande && premiere && dateIso(dateCommande) !== premiere) {
    avertissements.push(`La commande indique le ${dateCommande}, les échantillons ont été prélevés le ${premiere.split("-").reverse().join("/")} : date de prélèvement retenue.`);
  }

  return {
    laboratoire: "Eurofins Saverne",
    numeroRapport,
    cadre: /N° Projet\s*:\s*SRM/i.test(texte) ? "Suivi des performances SOLREM" : null,
    echantillons: ordre.map((n) => echantillons.get(n)!).filter((e) => e.valeurs.length > 0),
    nonRepris: [...nonRepris],
    avertissements,
  };
}

function lireLpl(lignes: string[], texte: string): LectureRapport {
  const avertissements: string[] = [];
  const parDossier = new Map<string, EchantillonExtrait>();
  const nonRepris = new Set<string>();
  let dossier = "";
  let dansResultats = false;
  for (let i = 0; i < lignes.length; i++) {
    const c = cellulesDe(lignes[i]);
    if (c[0] === "N° de Dossier" && c[1]) {
      dossier = c[1];
      dansResultats = false;
      if (!parDossier.has(dossier)) {
        parDossier.set(dossier, { numero: dossier, reference: "", date: null, heure: null, point: null, debitM3h: null, volume24h: null, type: "Ponctuel", valeurs: [], observations: [] });
      }
      continue;
    }
    const e = parDossier.get(dossier);
    if (!e) continue;
    if (c[0] === "Echantillon :" && lignes[i + 1]) e.reference = cellulesDe(lignes[i + 1])[0] ?? "";
    if (c[0] === "PARAMETRES" && c[1] === "RESULTAT") {
      dansResultats = true;
      continue;
    }
    if (!dansResultats || c.length < 3) continue;
    const libelle = nettoyerLibelle(c[0]);
    if (/prélèvement 24 ?h asservi/i.test(libelle)) e.type = "Moyen 24 h";
    const unite = uniteNormalisee(c[2]);
    if (/mesure du d[ée]bit/i.test(libelle) && unite === "m³/j") {
      e.volume24h = Number(c[1].replace(/\s/g, "").replace(",", "."));
      continue;
    }
    if (!unite) continue;
    const v = valeursDesCellules([c[1]])[0];
    if (!v) continue;
    const symbole = symboleDuLibelle(libelle);
    if (!symbole) {
      if (UNITES_CONCENTRATION.has(unite)) nonRepris.add(libelle);
      continue;
    }
    if (e.valeurs.some((x) => x.symbole === symbole)) {
      avertissements.push(`${libelle} : plusieurs lignes pour le même paramètre, seule la première est reprise.`);
      continue;
    }
    e.valeurs.push({ symbole, libelle, texte: v.texte, unite, reserves: [] });
  }
  // Date (et heure) de fin de prélèvement : « … le 10/04/2026 à 09:15 » (sans reprendre le nom du préleveur).
  for (const [d, e] of parDossier) {
    const bloc = texte.slice(Math.max(0, texte.indexOf(`N° de Dossier | ${d}`)));
    const m = bloc.match(/\ble (\d{2}\/\d{2}\/\d{4}) à\s*(?:\|\s*)?(\d{2}:\d{2})?/);
    if (m) {
      e.date = dateIso(m[1]);
      e.heure = m[2] ?? null;
    } else avertissements.push(`Dossier ${d} : date de prélèvement non trouvée.`);
    e.point = /bv4a|rejet|d[ée]canteur/i.test(e.reference) ? POINT_DECANTEUR : null;
    if (!e.point) avertissements.push(`Dossier ${d} : point de prélèvement non reconnu (« ${e.reference} »), à choisir.`);
  }
  const echantillons = [...parDossier.values()].filter((e) => e.valeurs.length > 0);
  return {
    laboratoire: "LPL",
    numeroRapport: echantillons.length === 1 ? echantillons[0].numero : "",
    cadre: echantillons.some((e) => e.type === "Moyen 24 h") ? "Autosurveillance arrêté préfectoral" : null,
    echantillons,
    nonRepris: [...nonRepris],
    avertissements,
  };
}

export type ParametreLecture = { id: string; symbole: string; unite: string };

export type Preremplissage = {
  libelle: string; // pour choisir l'échantillon (« 002 · Bassin (eaux brutes) · 02/12/2026 14:00 ») ; jamais la référence du laboratoire
  champs: Record<string, string>; // noms des champs du formulaire de dépôt
  repris: number;
  ignores: string[]; // paramètres reconnus mais absents de la base, ou d'unité incompatible
};

/** Champs du formulaire de dépôt pour chaque échantillon lu. */
export function preremplir(l: LectureRapport, parametres: ParametreLecture[]): Preremplissage[] {
  const parSymbole = new Map(parametres.map((p) => [p.symbole, p]));
  return l.echantillons.map((e) => {
    const champs: Record<string, string> = {
      laboratoire: l.laboratoire,
      numeroRapport: l.laboratoire === "LPL" ? e.numero : l.numeroRapport,
      type: e.type ?? "",
      ...(e.date ? { date: e.date } : {}),
      ...(e.point ? { point: e.point } : {}),
      ...(l.cadre ? { cadre: l.cadre } : {}),
      ...(e.volume24h !== null ? { volume24h: String(e.volume24h).replace(".", ",") } : {}),
      ...(e.debitM3h !== null ? { debitM3h: String(e.debitM3h).replace(".", ",") } : {}),
    };
    const obs = [`Lecture automatique du rapport ${l.laboratoire} n° ${champs.numeroRapport}, échantillon ${e.numero}${e.heure ? `, prélevé à ${e.heure}` : ""}.`, ...e.observations];
    champs.observations = obs.join(" ");
    const ignores: string[] = [];
    let repris = 0;
    for (const v of e.valeurs) {
      const p = parSymbole.get(v.symbole);
      const compatible = p && (p.unite === v.unite || (p.unite === "mg/L" && UNITES_CONCENTRATION.has(v.unite)));
      if (!p || !compatible) {
        ignores.push(`${v.libelle} (${v.texte} ${v.unite})`);
        continue;
      }
      champs[`v_${p.id}`] = [...v.reserves, v.texte].join(" ");
      champs[`u_${p.id}`] = p.unite === "mg/L" ? v.unite : p.unite;
      repris++;
    }
    const quand = e.date ? ` · ${e.date.split("-").reverse().join("/")}${e.heure ? ` ${e.heure}` : ""}` : "";
    return { libelle: `${e.numero} · ${e.point ?? "point à choisir"}${quand}`, champs, repris, ignores };
  });
}
