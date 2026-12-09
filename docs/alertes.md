# Alertes d'exploitation

Demande de Christel Lacome du 09/12/2026. Règles dans `src/lib/alertes.ts` (module pur, testé : `src/lib/alertes.test.ts`).

## Déclencheurs

| Alerte | Quand | Effet |
|---|---|---|
| pH de sortie hors 5,5 – 8,5 (AP du 23/01/2023) | saisie terrain | e-mail + message à l'intervenant |
| Boues du décanteur lamellaire ≥ seuil de vidange | saisie terrain | e-mail + événement « Vidange » (Ouvert) au journal |
| Couche d'hydrocarbures du séparateur intégré ≥ seuil de vidange | saisie terrain | idem, un seul événement pour les deux |
| Hydrocarbures totaux en hausse en sortie | affichage de Vue d'ensemble et Résultats | bandeau d'alerte (pas d'e-mail : les analyses arrivent hors application) |

Les seuils de vidange sont des paramètres de l'écran Météo (`seuilBouesCm`, `seuilHcSeparateurCm`), **à renseigner** : tant qu'ils sont vides, aucune alerte de vidange n'est émise (aucune valeur supposée). Source attendue : notice du constructeur du décanteur ou consigne du vidangeur.

## Hausse significative des hydrocarbures (règle proposée, à valider)

Sur les analyses de sortie retenues du rejet 2, dernière valeur quantifiée :
- au moins **× 1,5** la précédente ; si la précédente était « < LQ », comparaison à la LQ (jamais à 0) ;
- ou au moins **50 %** de la VLE en concentration du référentiel affiché.

Une dernière valeur « < LQ » ne déclenche rien.

## Destinataires et confidentialité

- Comptes **admin** et **pilotage** actifs, accès non échu, relus dans Airtable à chaque envoi ; aucune adresse en dur.
- Envoi en copie cachée ; les journaux du serveur ne contiennent que le nombre de destinataires acceptés ou refusés.
- Le prestataire vidangeur (SANEO, constante `PRESTATAIRE_VIDANGE`) **n'est pas contacté par l'application** : la demande d'intervention reste passée par PENA ; l'événement du journal est passé à « Résolu » une fois la vidange faite.
- Nécessite les variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (et `SMTP_FROM`) et `APP_URL` pour le lien.
