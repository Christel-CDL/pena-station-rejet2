# Écran « Météo et débit »

Maquette : `maquettes/Meteo.dc.html`. Route : `/meteo` (permission `consulter_suivis`). Référentiel choisi dans l'en-tête.

Le calcul complet relève de la phase 3 (sonde de niveau, automate, asservissement des pompes). L'écran montre dès maintenant ce qui est connu ; un paramètre manquant est affiché « à renseigner », jamais remplacé par une valeur type. L'application propose un débit, elle ne commande pas les pompes.

## Les quatre étapes
1. **Prévision** : J+1 à J+3 de la table MÉTÉO (pas journalier) ; total sur 72 h seulement si les trois jours sont connus.
2. **Volume ruisselé** = pluie (mm) × surface du bassin versant (ha) × 10 × coefficient de ruissellement. Surface et coefficient : à renseigner.
3. **Remplissage du bassin** : dernier niveau relevé (relevés validés CDL) ; en % dès que la hauteur correspondant à la capacité est connue. Capacité et hauteur : à renseigner.
4. **Débit conseillé** = le plus petit des plafonds connus ; aucun conseil sans plafond qualité ; provisoire tant que le plafond efficacité n'est pas fixé.

## Les trois plafonds
- **Qualité (flux)** : VLE flux ÷ concentration ÷ 24 h, paramètre le plus limitant du dernier prélèvement d'eaux traitées retenu, quel que soit son devenir (la concentration en sortie est ce qui compte pour conseiller un débit). Valeurs < LQ ignorées. Antea vA : pas de VLE flux.
- **Efficacité** : à fixer après les paliers 30 et 35 m³/h ; l'écran liste les débits déjà testés.
- **Capacité** : 35 m³/h, palier Q6 du plan d'essais SOLREM (docs/SOLREM_acces_donnees.md).

## Paramètres à fournir (PENA ou SOLREM)
Dans `src/lib/meteo-debit.ts`, `PARAMETRES_BASSIN` : surface du bassin versant du rejet 2 (ha), coefficient de ruissellement, capacité utile du bassin (m³), hauteur d'eau correspondante (cm). Voir PASSATION.md, points ouverts.

## Reste à faire (phase 3)
- Prévision au pas horaire (Météo-France AROME ou Open-Meteo).
- Validation tracée de la consigne (date, auteur, débit conseillé, débit appliqué).
- Alerte de risque de surverse ; l'arbitrage qualité / surverse relève de PENA.
