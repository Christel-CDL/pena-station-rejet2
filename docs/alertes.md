# Alertes d'exploitation

Demande de Christel Lacome du 09/12/2026. Règles dans `src/lib/alertes.ts` (module pur, testé : `src/lib/alertes.test.ts`).

## Déclencheurs

| Alerte | Quand | Effet |
|---|---|---|
| pH de sortie hors 5,5 – 8,5 (AP du 23/01/2023) | saisie terrain | e-mail + message à l'intervenant |
| Voyant boues du coffret d'alarme du décanteur lamellaire au rouge | saisie terrain | e-mail + événement « Vidange » (Ouvert) au journal : demande d'entretien |
| Voyant hydrocarbures (séparateur intégré) au rouge | saisie terrain | idem, un seul événement pour les deux |
| Hydrocarbures totaux en sortie ≥ 70 % de la VLE | affichage de Vue d'ensemble et Résultats | bandeau d'alerte |
| Nouveau rapport d'analyse déposé | dépôt (onglet « Déposer un rapport ») | e-mail « Nouveau rapport d'analyse à valider » avec lien vers l'onglet Validation ; la comparaison aux VLE se fait à la validation (ligne suivante), pas au dépôt, pour ne pas alerter sur une valeur mal recopiée |
| Dépassement de VLE (concentration et/ou flux) sur les eaux traitées rejetées, ou hydrocarbures ≥ 70 % de la VLE | validation d'une analyse (onglet Validation, administratrice) | e-mail ; référentiel applicable à la date du prélèvement ; eaux recirculées (indiqué par SOLREM) : pas d'alerte |

**Il n'existe pas de seuil de vidange chiffré** (décision du 10/12/2026, C. Lacome). Le décanteur lamellaire a un coffret d'alarme Labkotec idSET-34 (fourni par TECHNEAU, mis en service le 26/02/2026, rapport MES-SRT-001094-RAP3) : voyant vert = pas d'alarme ; voyant rouge = niveau haut atteint (boues ou couche d'hydrocarbures à la sonde), ou sonde hors d'eau, entretien à faire. Pas de sonde de niveau haut raccordée. L'intervenant relève l'état des voyants boues et hydrocarbures à chaque passage (vert, rouge ou « non relevé », choix obligatoire) ; un voyant non relevé ne déclenche rien et n'est jamais supposé vert. Sources : rapport de constats CDL CS26-016 des 09 et 10/12/2026 ; notice Labkotec idSET-34, DOC001912-THN-FR-3 du 15/01/2024 (§ 6.1, 7.1).

Les anciens paramètres « seuil de vidange » (`seuilBouesCm`, `seuilHcSeparateurCm`, ajoutés le 09/12/2026, jamais renseignés) sont retirés de l'écran Météo ; leurs lignes restent dans la table PARAMÈTRES DU BASSIN avec une note d'historique. Les champs en cm des relevés (jamais remplis) restent dans Airtable, marqués abandonnés.

## Hydrocarbures totaux (règle fixée par Christel Lacome le 09/12/2026)

Alerte dès que la dernière analyse de sortie retenue du rejet 2 atteint **70 % de la VLE** en concentration du référentiel affiché (10 mg/L en vigueur et au 01/01/2027, soit 7 mg/L). Une dernière valeur « < LQ » ne déclenche rien. Avec la proposition Antea vA, la VLE lue dans la table SEUILS est de 5 mg/L (enregistrement sans source ni statut de vérification), d'où une alerte à 3,5 mg/L ; aucune modification faite le 09/12/2026 dans l'attente de la vérification sur le document Antea.

## Destinataires et confidentialité

- Comptes **admin** et **pilotage** actifs, accès non échu, relus dans Airtable à chaque envoi ; aucune adresse en dur.
- Envoi en copie cachée ; les journaux du serveur ne contiennent que le nombre de destinataires acceptés ou refusés.
- Le prestataire vidangeur (SANEO, constante `PRESTATAIRE_VIDANGE`) **n'est pas contacté par l'application** : la demande d'intervention reste passée par PENA ; l'événement du journal est passé à « Résolu » une fois l'entretien fait et le voyant revenu au vert. Le constructeur demande un contrôle du coffret au moins tous les 6 mois (test par appui de 3 s, nettoyage des sondes).
- Nécessite les variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (et `SMTP_FROM`) et `APP_URL` pour le lien.
