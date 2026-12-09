# Écran « Météo et débit »

Maquette : `maquettes/Meteo.dc.html`. Route : `/meteo` (permission `consulter_suivis`). Référentiel choisi dans l'en-tête.

Le calcul complet relève de la phase 3 (raccordement des sondes de niveau, automate, asservissement des pompes). L'écran montre dès maintenant ce qui est connu ; un paramètre manquant est affiché « à renseigner », jamais remplacé par une valeur type. L'application propose un débit, elle ne commande pas les pompes.

## Les quatre étapes
1. **Prévision** : J+1 à J+3 de la table MÉTÉO (pas journalier) ; total sur 72 h seulement si les trois jours sont connus.
2. **Volume ruisselé** = pluie (mm) × surface du bassin versant (ha) × 10 × coefficient de ruissellement. Surface et coefficient : à renseigner.
3. **Niveau d'eau du bassin** : dernier niveau relevé (relevés validés CDL). Le niveau relevé est la **hauteur d'eau indiquée par SOLREM** (sondes de niveau), prise telle quelle ; la conversion « hauteur utile − distance sous la bordure » a été abandonnée après vérification (C. Lacome, 09/12/2026). Aucun taux de remplissage n'est calculé : le rapport hauteur d'eau ÷ hauteur utile (280 cm) ne représente pas le remplissage réel (C. Lacome, 09/12/2026) ; la relation hauteur–volume du bassin reste à établir (phase 3).
4. **Débit conseillé** = le plus petit des plafonds connus ; aucun conseil sans plafond qualité ; provisoire tant que le plafond efficacité n'est pas fixé.

## Les trois plafonds
- **Qualité (flux)** : VLE flux ÷ concentration ÷ 24 h, paramètre le plus limitant du dernier prélèvement d'eaux traitées retenu, quel que soit son devenir (la concentration en sortie est ce qui compte pour conseiller un débit). Valeurs < LQ ignorées. Antea vA : pas de VLE flux.
- **Efficacité** : à fixer après les paliers 30 et 35 m³/h ; l'écran liste les débits déjà testés.
- **Capacité** : 35 m³/h, palier Q6 du plan d'essais SOLREM (docs/SOLREM_acces_donnees.md) ; **32,40 m³/h avec les VLE au 01/01/2027** (C. Lacome, 09/12/2026 ; `capaciteStation`).

## Paramètres du bassin (décision du 09/12/2026)
Surface du bassin versant du rejet 2 (ha), coefficient de ruissellement (0 à 1), capacité utile du bassin (m³), hauteur d'eau correspondante (cm). Table Airtable `PARAMÈTRES DU BASSIN` (`tblnOe5k9sDQIrOe6`), une ligne par paramètre, valeur vide = « à renseigner ».
- Saisie dans l'écran Météo et débit, bloc « Paramètres du bassin », par l'administratrice et le pilotage (droit `parametrer_bassin`, revérifié dans l'action).
- Bornes de plausibilité, source obligatoire ; vider la valeur la remet « à renseigner ». Chaque modification est signée (« Modifié par »), datée et ajoutée à l'historique (ancienne → nouvelle valeur, source), jamais réécrit.
- Code : `src/lib/parametres-bassin.ts` (règles testées), `src/lib/airtable/parametres-bassin.ts`, `src/app/meteo/actions.ts`.

## Reste à faire (phase 3)
- Prévision au pas horaire (Météo-France AROME ou Open-Meteo).
- Validation tracée de la consigne (date, auteur, débit conseillé, débit appliqué).
- Alerte de risque de surverse ; l'arbitrage qualité / surverse relève de PENA.
