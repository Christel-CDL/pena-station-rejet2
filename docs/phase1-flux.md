# Phase 1 – Écran « Flux »

Maquette : `maquettes/Flux.dc.html`. Route : `/flux` (permission `consulter_suivis`). Référentiel choisi dans l'en-tête.

## Règles (docs/regles-calcul.md, § Conformité en flux)
- Flux du jour (g/j) = concentration (mg/L) × volume du jour (m³).
- Volume du jour : volume mesuré sur 24 h s'il existe, sinon compteur de l'unité (signalé « compteur », ou « compteur, majorant » si les relevés sont espacés de plus de 24 h ; détail au survol), sinon débit de traitement lors de la mesure × 24 h (signalé « débit × 24 h ») ; règle détaillée dans `docs/regles-calcul.md` (décision du 10/12/2026). Relevés validés seulement.
- VLE flux : valeurs de l'AP du 23/01/2023 (rejet 2, débit de référence 1 012,17 m³/j), sans recalcul. Antea vA (non validée) : VLE flux = concentration Antea × débit de calcul × 24 h, débit de calcul 32 m³/h (Antea a calculé sur 32,7 m³/h ; arrondi à 32 par prudence, décision du 10/12/2026). Variable `DEBIT_CALCUL_ANTEA_M3H` (`src/lib/airtable/mesures-regles.ts`, `completerFluxAntea`), affichée à droite du bouton Aperçu. Une VLE flux saisie dans Airtable pour Antea prime sur le calcul.
- Graphiques : avant finition (sortie du décanteur) à gauche, après l'unité à droite ; mêmes paramètres dans le même ordre (d'abord ceux tracés des deux côtés), « non analysé » ou « < LQ » écrit quand un côté n'a pas de valeur (décision du 10/12/2026).
- < LQ : flux majorant « < LQ × volume », jamais 0 ; conforme si le majorant respecte la VLE, sinon non interprétable.
- Eaux recirculées : pas de rejet, ni flux ni conformité (décision du 08/12/2026) ; les recirculations consécutives sont regroupées sur une ligne.
- Devenir « À confirmer » : calculé comme rejeté (prudence) et signalé dans la légende du graphique.
- Débit maximal conseillé = VLE flux ÷ concentration ÷ 24 h, paramètre le plus limitant. Proposition seulement : l'app ne commande pas les pompes.
- Seules les analyses « Validé CDL » (aperçu administratrice `?apercu=1`).

## Contenu
1. Flux du jour en % de la VLE flux (`BarresMaximum`, 09/12/2026) : une ligne par paramètre, barre jusqu'au flux le plus élevé de la période (valeur et date écrites au bout), un trait blanc par autre prélèvement, ligne rouge à 100 %, échelle fixe 0–150 % (barre coupée et marquée ▶ au-delà). Les barres verticales groupées (une par prélèvement) devenaient illisibles avec les nombreux paramètres et campagnes ; les valeurs de chaque prélèvement restent dans le tableau « Flux journaliers ».
2. « Ce qui s'applique » : extraits de l'AP (art. 4.3.9.1 et 9.2.4, voir docs/reglementation.md) et règles de l'application.
3. Tableau des flux journaliers avec voyants, volume, débit maximal conseillé et rejet au milieu.

## Reste à faire
- (Fait) Commentaire d'analyse signé, commun aux écrans : docs/commentaires-analyse.md.

## Pluie, volume traité et niveau du bassin (déplacé ici le 09/12/2026)

Le graphique est placé sous « Flux journaliers », avec les cartes volume traité cumulé, niveau du bassin, pluie sur 7 jours et prévisions. Composant `src/components/GraphiqueBassin.tsx`.

**Périodes**
- **Depuis la mise en route (par mois)**, période par défaut : une colonne par mois (`colonnesMois`, `src/lib/exploitation.ts`).
  - Pluie et volume traité sont cumulés sur le mois.
  - Le niveau du bassin est la moyenne des relevés du mois.
  - Niveau affiché = hauteur d'eau indiquée par SOLREM (sondes de niveau, ou pige si elle est installée), sans conversion (décision du 09/12/2026).
  - Un mois sans donnée reste vide, jamais 0. Un volume tiré d'un écart d'index est compté au mois du relevé qui le porte.
- **30 jours et 90 jours** : une colonne par jour.
  - Fond gris pour les jours de recirculation.
  - Volume en bleu clair quand il vient d'un écart d'index sur plusieurs jours.

**Lisibilité** (corrections demandées le 09/12/2026)
- Graduations rondes sur chaque axe des ordonnées, de 3 à 6 traits (`graduations`, `src/lib/graphique.ts`).
- Un trait par jour sur l'axe des dates, et des repères verticaux en pointillé qui relient chaque date étiquetée à ses barres.
- Étiquettes de dates espacées d'au moins 46 unités du graphique. La dernière date est toujours affichée, et l'étiquette qui la touchait est retirée (`etiquettesVisibles`).
- Valeurs écrites au-dessus des barres en mode mensuel, avec une marge sous le titre.

**Aperçu administratrice** : le bouton d'aperçu inclut à la fois les analyses et les relevés non validés.

## Devenir des eaux traitées : tous les prélèvements en rejet (09/12/2026)

À la demande de Christel, pour tester la conformité en flux sur un plus grand nombre de valeurs, y compris les prélèvements à pH non conforme, les 7 prélèvements du rejet 2 ont été passés en « Rejeté au milieu ».

Valeurs antérieures, pour revenir en arrière si besoin :

| Date | Prélèvement | Devenir avant le 09/12 |
|---|---|---|
| 17/11/2026 | 10 m³/h | Recirculé vers le bassin |
| 18/11/2026 | 10 m³/h | Recirculé vers le bassin |
| 19/11/2026 | 15 m³/h (deux prélèvements) | Recirculé vers le bassin |
| 23/11/2026 | 20 m³/h | Recirculé vers le bassin |
| 24/11/2026 | 20 m³/h | À confirmer |
| 25/11/2026 | 25 m³/h | À confirmer |

## Règle de recirculation (09/12/2026)

Christel a précisé : la recirculation n'est retenue **que si SOLREM l'indique**. Les valeurs « Recirculé vers le bassin » ci-dessus reposaient sur sa déclaration du 08/12, pas sur SOLREM. Les courriels de V. Lorcet (SOLREM) du 18/11, 23/11, 27/11 et 08/12 ne mentionnent aucune recirculation : celui du 18/11 signale seulement que l'alimentation de l'unité a été suspendue la nuit. Les 7 prélèvements restent donc « Rejeté au milieu ». Une ligne datée du 09/12/2026 a été ajoutée aux Observations des 5 prélèvements qui citaient la recirculation, sans réécrire le texte d'origine.

## Référence avant finition (09/12/2026)

Les campagnes LPL de 2026 en sortie du décanteur (bilans 24 h, volume rejeté mesuré) figurent en tête du tableau, sur fond beige, et dans un graphique séparé (même présentation, barres grises). Flux = concentration × volume mesuré ; pas de débit conseillé. Elles montrent le rejet avant la mise en service de l'unité ; elles ne jugent pas l'unité (`avantFinition` dans `src/lib/flux.ts`).
