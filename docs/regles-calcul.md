# Règles de calcul et d'affichage (validées avec Christel le 08/12/2026)

## Conformité en concentration
- Valeur mesurée ≤ VLE (et ≥ borne basse pour le pH) → conforme.
- Valeur < LQ : conforme si LQ ≤ VLE ; sinon « non interprétable (LQ > seuil) ».
- Aucun seuil chargé → « sans seuil ».
- Unités : convertir en mg/L avant comparaison (Eurofins rend les métaux en mg/L sur les rejets 1 à 4, en µg/L à partir du rejet 5).

## Conformité en flux
- Flux du jour (g/j) = concentration (mg/L) × volume du jour (m³).
- Volume du jour :
  1. volume mesuré sur 24 h (bilan 24 h du laboratoire), s'il existe ;
  2. sinon, compteur de l'unité (décision de Christel du 10/12/2026, `src/lib/volume-compteur.ts`), eaux traitées par l'unité seulement :
     - relevé de fin : relevé validé du jour du prélèvement au même débit de traitement, à défaut le premier relevé du jour ;
     - relevé de début : le relevé de compteur précédent ;
     - écart ≤ 24 h : écart d'index ramené à 24 h ; écart > 24 h : tout l'écart d'index est attribué au jour du prélèvement (majorant, le jour exact du rejet n'étant pas connu) ;
     - rien si l'index recule (remise à zéro) ou si une heure manque ;
  3. à défaut : débit de traitement lors de la mesure × 24 h (méthode demandée par Christel le 08/12/2026).
- La méthode retenue est affichée (Flux, Vue d'ensemble, Validation, bilan mensuel).
- Le compteur compte aussi l'eau recirculée : son volume est un majorant du volume rejeté.
- Comparer à la VLE flux de l'AP (pas à un recalcul).
- Eaux recirculées : flux rejeté nul ; afficher « Pas de rejet ».
- Valeur < LQ : flux affiché « < LQ × volume ».

Exemple de contrôle (prélèvement du 25/11/2026, débit × 24 h) : Cu 36,2 µg/L × 600 m³/j = 21,7 g/j > 11 g/j → non conforme en flux ; Zn 45 µg/L × 600 = 27 g/j < 86 g/j → conforme.
Avec le compteur (24/11 10:24 → 25/11 10:24 : 795 − 511 = 284 m³ en 24 h) : Cu 36,2 µg/L × 284 m³/j = 10,3 g/j ≤ 11 g/j → conforme en flux.

## Débit maximal conseillé (qualité)
Débit max (m³/h) = VLE flux (g/j) ÷ concentration (mg/L = g/m³) ÷ 24, pour le paramètre le plus limitant.
Exemple : Cu 36,2 µg/L → 11 ÷ 0,0362 ÷ 24 = 12,7 m³/h.

## Abattement
- (entrée − sortie) ÷ entrée, sur un même jour.
- Sortie < LQ : afficher « > x % » calculé avec la LQ.
- Les rejets 1 à 5 (mise en route, résine neuve) sont à distinguer visuellement.

## Affichage
- Conforme : point vert #1F8A4C ; non conforme : carré orange #C2410C ; non interprétable : cercle gris creux.
- Pas de « × n » de dépassement.
- Les trois référentiels sont sélectionnables ; le référentiel Antea est signalé « proposition non validée ». Sa VLE flux est calculée : concentration × 32 m³/h × 24 h = concentration × 768 m³/j (exemple : Cu 0,06 mg/L → 46,08 g/j). Antea a dimensionné sur 32,7 m³/h ; 32 m³/h retenus par prudence (VLE flux légèrement plus basse), décision du 10/12/2026.

## Eaux recirculées (décision du 08/12/2026, C. Lacome)
- Source : la recirculation n'est retenue que si SOLREM l'indique (décision du 09/12/2026). Sinon, « Rejeté au milieu ».
- Sans rejet au milieu (devenir « Recirculé vers le bassin »), aucune conformité n'est jugée : ni voyant, ni orange, ni ⚠. Ces analyses servent seulement à vérifier l'efficacité du traitement.
- Devenir « À confirmer » : jugé comme s'il y avait eu rejet (prudence), jusqu'à confirmation par SOLREM.
- Relevés in situ en « Recirculation » ou « Pas de rejet » : pH sortie hors plage non signalé dans le tableau (l'alerte de terrain à la saisie reste).
