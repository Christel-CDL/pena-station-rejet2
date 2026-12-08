# Phase 1 – Écran « Flux »

Maquette : `maquettes/Flux.dc.html`. Route : `/flux` (permission `consulter_suivis`). Référentiel choisi dans l'en-tête.

## Règles (docs/regles-calcul.md, § Conformité en flux)
- Flux du jour (g/j) = concentration (mg/L) × volume du jour (m³).
- Volume du jour : volume mesuré sur 24 h s'il existe, sinon débit de traitement lors de la mesure × 24 h (signalé « débit × 24 h »).
- VLE flux : valeurs de l'AP du 23/01/2023 (rejet 2, débit de référence 1 012,17 m³/j), sans recalcul. Antea vA n'a pas de VLE flux : message dédié.
- < LQ : flux majorant « < LQ × volume », jamais 0 ; conforme si le majorant respecte la VLE, sinon non interprétable.
- Eaux recirculées : pas de rejet, ni flux ni conformité (décision du 08/12/2026) ; les recirculations consécutives sont regroupées sur une ligne.
- Devenir « À confirmer » : calculé comme rejeté (prudence) et signalé dans la légende du graphique.
- Débit maximal conseillé = VLE flux ÷ concentration ÷ 24 h, paramètre le plus limitant. Proposition seulement : l'app ne commande pas les pompes.
- Seules les analyses « Validé CDL » (aperçu administratrice `?apercu=1`).

## Contenu
1. Flux du jour en % de la VLE flux (barres, ligne rouge à 100 %).
2. « Ce qui s'applique » : extraits de l'AP (art. 4.3.9.1 et 9.2.4, voir docs/reglementation.md) et règles de l'application.
3. Tableau des flux journaliers avec voyants, volume, débit maximal conseillé et rejet au milieu.

## Reste à faire
- (Fait) Commentaire d'analyse signé, commun aux écrans : docs/commentaires-analyse.md.
