# Phase 1 – Écran « Efficacité »

Maquette : `maquettes/Efficacite.dc.html`. Route : `/efficacite` (permission `consulter_suivis`).

## Règles de calcul (docs/regles-calcul.md, § Abattement)
- Abattement = (entrée − sortie) ÷ entrée, **sur le même prélèvement**.
- Appariement eau traitée ↔ eau brute : même n° de rapport Eurofins ; à défaut, l'unique eau brute du même jour. Sinon, pas d'abattement (les prélèvements concernés sont listés sous le tableau). Rien n'est supposé.
- Sortie < LQ : abattement calculé avec la LQ, affiché « > x % ». Entrée < LQ : pas d'abattement.
- Abattement négatif (sortie plus chargée que l'entrée) : conservé et écrit ; la barre est posée à 0.
- pH, conductivité, température : exclus (pas des grandeurs abattues).
- Mise en route (résine neuve) = rejets 1 à 5 = prélèvements jusqu'au **23/11/2026 inclus** (`FIN_MISE_EN_ROUTE`, `src/lib/efficacite.ts`). La maquette incluait le 23/11 dans les barres « après mise en route » : la règle documentée prévaut.
- Seules les analyses « Validé CDL » sont retenues (aperçu administratrice `?apercu=1`).

## Contenu
1. Barres horizontales (`BarresHorizontales`) : une ligne par paramètre mesuré après l'unité de finition, une barre par prélèvement (référence « décanteur seul » en gris, unité en bleu), valeur écrite au bout de la barre. Les paramètres analysés seulement en référence sont cités sous le graphique et lus dans le tableau de référence (09/12/2026 : l'ancien graphique en barres verticales devenait illisible avec les nombreux paramètres de la campagne LPL).
2. Entrée → sortie pour un paramètre (Cuivre par défaut, `?param=`), seuils en lignes verticales (VLE en rouge, Antea en violet, signalée non validée). Un seuil > 1,5 × la plus forte mesure est écrit « hors échelle » sous le graphique.
3. Tableau par palier de débit (débit lors du prélèvement), limité aux paramètres ayant un abattement, avec une colonne « Contexte » : mise en route, nombre de prélèvements, faits datés du JOURNAL avec leur source.

## Reste à faire
- Commentaire d'analyse : construit, commun aux écrans (docs/commentaires-analyse.md).

## Référence avant finition (09/12/2026)

Campagnes LPL de 2026 en sortie du décanteur lamellaire appariées à l'entrée du décanteur (point « Bassin (eaux brutes) », point d'eaux brutes de SOLREM) : abattement du décanteur seul, affiché en gris à côté de l'abattement décanteur + unité de finition (`reference`, `referenceSansEntree` dans `src/lib/efficacite.ts`). Les campagnes sans analyse de l'entrée sont listées sans abattement. Comparaison indicative : les campagnes et les prélèvements de l'unité ne sont pas simultanés.

- Tableau de référence transposé (09/12/2026) : paramètres en lignes, prélèvements en colonnes (colonne « décanteur seul » sur fond beige).
