# CLAUDE.md – pena-station-rejet2

Application de pilotage de l'unité de traitement de finition du **rejet 2 (ex-BV4a)** de PENA Métaux (Mérignac), exploitée par SOLREM. Lire `PASSATION.md` avant toute chose.

## Règles métier non négociables

- Conformité = **concentration ET flux** (AP du 23/01/2023, art. 4.3.9.1). Les deux voyants s'affichent séparément.
- Flux du jour = concentration × volume du jour. Tant qu'il n'y a pas de débitmètre : volume du jour = débit de traitement lors de la mesure × 24 h. Ensuite : volume réellement rejeté (écart d'index sur 24 h).
- VLE flux = valeurs de l'AP pour le rejet 2 (débit de référence 1 012,17 m³/j), pas un recalcul.
- Valeur < LQ : conservée comme « < LQ », **jamais 0**. Conforme si LQ ≤ VLE, sinon « non interprétable ».
- pH : plage 5,5 – 8,5.
- Trois référentiels : VLE en vigueur (jusqu'au 31/12/2026), VLE au 01/01/2027, proposition Antea vA (non validée, à signaler comme telle).
- Résultats Eurofins avec réserve (▲ accréditation retirée, # délai dépassé) : afficher la réserve.
- Eaux recirculées : pas de flux rejeté.
- Vocabulaire : « rejet 2 », jamais « BV4a » seul. Les prélèvements sont repérés par leur date, jamais « Rejet n » ou « Rn ».
- Règles réglementaires (fixes, sourcées) et commentaires d'analyse (évolutifs, signés auteur + date + statut) toujours affichés séparément.
- Onglet Contrat : rôles admin et pilotage uniquement.

## Affichage

- Conforme : point vert #1F8A4C (avec `aria-label`). Non conforme : carré orange #C2410C. Pas de « × n » de dépassement.
- Formater les nombres côté app (Airtable renvoie des précisions d'affichage erronées).
- Écrans en français, accessibles (contraste 4.5:1, cibles 44 px), saisie terrain pensée pour le téléphone.

## Sécurité et confidentialité

- Clé Airtable et secrets uniquement côté serveur, dans des variables d'environnement, jamais commités.
- Rôles : admin, pilotage, prestataire, lecture seule. Le rôle « prestataire » (SOLREM) saisit les passages et consulte tous les suivis, sans Contrat ni exports.
- Données confidentielles (RGPD) : pas de téléphone ni d'e-mail en dur, pas de données personnelles dans les logs.
- L'app propose un débit, elle ne commande pas les pompes.

## Sources

- Base Airtable `appn5Gtbi8ZiiSiLX` : voir `docs/airtable-schema.md`.
- Réglementation : `docs/reglementation.md`.
- Maquettes : `maquettes/*.dc.html`.
