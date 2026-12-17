# Carnet de maintenance des équipements (onglet « Maintenance »)

Demande SOLREM du 15/12/2026 ; arbitrages de C. Lacome du 16/12/2026. La maintenance relève de l'exploitant : l'AP du 23/01/2023 fixe des objectifs de rejet, pas les moyens, et n'est pas citée dans le carnet.

## Données (Airtable)

- **ÉQUIPEMENTS** : les lignes du contrat (« Ensemble du contrat ») restent dans le tableau Équipements de l'onglet Exploitation ; depuis le 17/12/2026 (décision de C. Lacome), elles sont aussi proposées au carnet, sans repère ni localisation, en attendant le PID de SOLREM. Les organes (sondes, pompes, électrovannes, compartiments…) et ouvrages (décanteur lamellaire) ont le niveau « Organe » ou « Ouvrage » et n'apparaissent que dans le carnet. Repère et localisation : légendes du PID transmis par SOLREM, jamais inventés.
- Le décanteur lamellaire est un seul ouvrage à trois compartiments (boues amont, boues aval, séparateur d'hydrocarbures) ; le coffret Labkotec idSET-34 (alarmes de niveau boues et hydrocarbures) en est un organe.
- **MAINTENANCES** : une ligne par intervention. Voir `docs/airtable-schema.md`.

## Règles (`src/lib/maintenance.ts`, testées)

- Onglet affiché dès qu'un équipement actif est proposé au carnet (ensemble du contrat, organe ou ouvrage ; décision du 17/12/2026).
- Saisie : `saisir_maintenance` (admin, pilotage, prestataire), revérifié dans la Server Action. Date passée admise, future refusée ; équipement actif ; nature, résultat, organisme dans les listes ; opérateur obligatoire ; observations obligatoires si non conforme.
- Pièces jointes : PDF, JPEG, PNG reconnus à leur signature, 5 Mo et 3 fichiers au plus. Photos sans personnes.
- Nom de l'opérateur : visible de l'administratrice, du pilotage et des prestataires ; jamais des comptes en lecture, ni au bilan, ni transmis à l'app de suivi PENA.
- Échéance : dernier étalonnage conforme (à défaut, dernière intervention) + périodicité donnée par SOLREM. Sans périodicité : « Périodicité à renseigner ». Échéance dépassée : carré orange #C2410C avec texte.
- Contre-lavages et nettoyages courants : carnet seul, pas de ligne au journal d'exploitation.

## Reste à faire

- Créer les organes d'après le PID de SOLREM (actuel et prévisionnel) et leurs périodicités.
- Rubrique « Maintenance faite pendant ce passage » dans le relevé de passage.
- Lien avec le journal : clôture de l'événement « Vidange » par une vidange saisie sur un compartiment du décanteur ; événement pour une maintenance corrective, un remplacement, un changement de média, une mise hors service ou un étalonnage non conforme.
- Correction et suppression par l'administratrice (motif, historique), « Dernier étalonnage » de ÉQUIPEMENTS déduit du carnet.
