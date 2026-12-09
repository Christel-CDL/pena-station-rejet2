# Alertes d'exploitation

Demande de Christel Lacome du 09/12/2026. Règles dans `src/lib/alertes.ts` (module pur, testé : `src/lib/alertes.test.ts`).

## Déclencheurs

| Alerte | Quand | Effet |
|---|---|---|
| pH de sortie hors 5,5 – 8,5 (AP du 23/01/2023) | saisie terrain | e-mail + message à l'intervenant |
| Boues du décanteur lamellaire ≥ seuil de vidange | saisie terrain | e-mail + événement « Vidange » (Ouvert) au journal |
| Couche d'hydrocarbures du séparateur intégré ≥ seuil de vidange | saisie terrain | idem, un seul événement pour les deux |
| Hydrocarbures totaux en sortie ≥ 70 % de la VLE | affichage de Vue d'ensemble et Résultats | bandeau d'alerte |
| Nouveau rapport d'analyse déposé | dépôt (onglet « Déposer un rapport ») | e-mail « Nouveau rapport d'analyse à valider » avec lien vers l'onglet Validation ; la comparaison aux VLE se fait à la validation (ligne suivante), pas au dépôt, pour ne pas alerter sur une valeur mal recopiée |
| Dépassement de VLE (concentration et/ou flux) sur les eaux traitées rejetées, ou hydrocarbures ≥ 70 % de la VLE | validation d'une analyse (onglet Validation, administratrice) | e-mail ; référentiel applicable à la date du prélèvement ; eaux recirculées (indiqué par SOLREM) : pas d'alerte |

Les seuils de vidange sont des paramètres de l'écran Météo (`seuilBouesCm`, `seuilHcSeparateurCm`), **à renseigner** : tant qu'ils sont vides, aucune alerte de vidange n'est émise (aucune valeur supposée). Source attendue : notice du constructeur du décanteur ou consigne du vidangeur.

## Hydrocarbures totaux (règle fixée par Christel Lacome le 09/12/2026)

Alerte dès que la dernière analyse de sortie retenue du rejet 2 atteint **70 % de la VLE** en concentration du référentiel affiché (10 mg/L en vigueur et au 01/01/2027, soit 7 mg/L). Une dernière valeur « < LQ » ne déclenche rien. Avec la proposition Antea vA, la VLE lue dans la table SEUILS est de 5 mg/L (enregistrement sans source ni statut de vérification), d'où une alerte à 3,5 mg/L ; aucune modification faite le 09/12/2026 dans l'attente de la vérification sur le document Antea.

## Destinataires et confidentialité

- Comptes **admin** et **pilotage** actifs, accès non échu, relus dans Airtable à chaque envoi ; aucune adresse en dur.
- Envoi en copie cachée ; les journaux du serveur ne contiennent que le nombre de destinataires acceptés ou refusés.
- Le prestataire vidangeur (SANEO, constante `PRESTATAIRE_VIDANGE`) **n'est pas contacté par l'application** : la demande d'intervention reste passée par PENA ; l'événement du journal est passé à « Résolu » une fois la vidange faite.
- Nécessite les variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (et `SMTP_FROM`) et `APP_URL` pour le lien.
