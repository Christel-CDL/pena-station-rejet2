# Phase 1 – Écran « Vue d'ensemble » (08/12/2026)

Maquette : `maquettes/Main.dc.html`. Code : `src/app/page.tsx`, calculs dans `src/lib/conformite/regles.ts` et `src/lib/vue-ensemble.ts` (testés).

## Ce que l'écran affiche
- Sélecteur de référentiel (`?ref=vigueur|2027|antea`) ; par défaut, le référentiel applicable à la date du jour. Antea est signalé « proposition non validée ».
- Cartes : état du rejet (d'après le champ « Devenir des eaux traitées » de la dernière analyse), dernière analyse laboratoire, débit maximal conseillé (paramètre limitant, VLE flux ÷ concentration ÷ 24), prochain passage (en attente de la table PASSAGES).
- Tableau de conformité de la dernière analyse des eaux traitées : voyant concentration et voyant flux séparés, flux du jour = concentration × volume (mesure 24 h, sinon compteur de l'unité, sinon débit × 24 h ; méthode affichée), < LQ conservé, réserves Eurofins (▲, #), paramètres de l'arrêté non analysés.
- Texte réglementaire (AP du 23/01/2023, art. 4.3.9.1 et 9.2.4) distinct des observations saisies.
- Graphiques cuivre (trois références) et pH (plage 5,5 – 8,5), eaux recirculées en fond gris, tableau des valeurs pour les lecteurs d'écran.
- Abattement entrée → sortie du même jour ; journal d'exploitation (6 derniers événements).

## Règle de validation
Seuls les prélèvements cochés « Validé CDL » alimentent l'écran (PASSATION § 5 bis). Un compte qui peut valider (admin) dispose d'un aperçu `?apercu=1` incluant les non validés, avec bandeau d'avertissement ; les autres rôles ne peuvent pas l'activer (contrôle serveur).

## Reste à faire
- Table PASSAGES (carte « Prochain passage », tableau des passages).
- Volume traité cumulé : en attente d'un index compteur fiable (les valeurs SOLREM de novembre mélangent index et volumes).
- Export PDF mensuel.
