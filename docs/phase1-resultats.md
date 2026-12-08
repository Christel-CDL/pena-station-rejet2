# Phase 1 – Écran Résultats (`/resultats`)

Maquette : `maquettes/Resultats.dc.html`. Accès : permission `consulter_suivis` (tous les rôles).

## Contenu

- **Filtres** (liens, conservés d'un filtre à l'autre) : période (depuis la mise en route, 30 derniers jours, mois en cours), source (laboratoire + in situ, laboratoire, in situ), référentiel de seuils (pastilles de l'en-tête ; Antea vA signalée « non validée »).
- **Courbes** : une par paramètre ayant un seuil dans le référentiel choisi et au moins une mesure en sortie. Métaux en µg/L. Point creux = < LQ tracé à la LQ ; zone grise = eaux recirculées ; pH avec la bande 5,5 – 8,5. Tableau des valeurs sous chaque courbe.
- **Tous les résultats – eaux traitées** (rejet 2, points « Sortie résine » et « Regard du rejet ») : date (n° 1, n° 2 si plusieurs prélèvements le même jour), rejet au milieu, débit, n° de rapport, puis un paramètre par colonne.
  - Au-dessus du seuil : orange gras avec carré orange (pas de « × n »).
  - < LQ conservé (« < 0,4 »), jamais 0 ; ⚠ si la LQ dépasse le seuil (non interprétable).
  - Réserves Eurofins : ▲ accréditation retirée, # délai de mise en analyse dépassé.
- **Mesures in situ** (relevés d'exploitation) : état du rejet, débit, pH, température, conductivité, turbidité en entrée et en sortie. Indicatives ; pH sortie hors plage en orange gras, sans voyant de non-conformité (ce n'est pas une analyse de laboratoire).

Seules les analyses et relevés **Validé CDL** sont affichés ; l'administratrice peut activer l'aperçu des non validés (`?apercu=1`).

## « Rejet au milieu »

Champ « Devenir des eaux traitées » du prélèvement (Rejeté au milieu / Recirculé vers le bassin / À confirmer). Il conditionne le flux rejeté (eaux recirculées : pas de flux).

- SOLREM (`saisir_passage`) peut le renseigner tant qu'il est vide ou « À confirmer ».
- L'administratrice (`corriger_saisie`) peut toujours le corriger.
- Règle revérifiée dans la Server Action `changerDevenir` sur la valeur relue dans Airtable ; un prélèvement non validé n'est modifiable que par qui peut valider.

## Export Excel

`/resultats/export` : CSV (séparateur « ; », virgule décimale, UTF-8 avec BOM) du tableau, avec les mêmes filtres et une note de légende. Réservé à la permission `exporter` (administratrice, pilotage) ; refus 403 sinon (SOLREM n'exporte pas). Formules neutralisées (cellule commençant par = + - @).

## Reste à faire

- Résultats des eaux brutes et abattement : écran Efficacité.
- Flux : écran Flux.
