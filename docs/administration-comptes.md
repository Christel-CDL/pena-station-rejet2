# Administration des comptes

Livré le 09/12/2026. Répond à la maquette Admin (« Administratrice : tout, plus la gestion des comptes ») et à la règle de PASSATION.md : personne d'autre que l'administratrice n'accède à la base Airtable ; tous les autres passent par l'app.

## Accès

- Onglet **Comptes** (`/comptes`) visible et accessible avec le droit `gerer_comptes` : **administratrice seule**. Le droit est revérifié dans les pages et dans chaque Server Action (`ajouterCompte`, `changerCompte`). Un autre rôle est renvoyé vers la vue d'ensemble.
- Liste triée (actifs d'abord, puis par nom) : nom, organisation, rôle, statut, validité (« Permanent », « Jusqu'au … », « Expiré le … »). Les fiches incomplètes d'Airtable (sans e-mail ou sans rôle valide) sont signalées à part, sans être affichées comme des comptes.
- Un panneau rappelle les droits de chaque rôle (`DROITS_ROLE`, `src/lib/comptes.ts`).

## Création

Champs : e-mail, nom, organisation (SOLREM, PENA Métaux, CDL Expertises proposés, saisie libre possible), rôle (prestataire, pilotage, lecture), fin d'accès facultative, case « Envoyer une invitation ».

Contrôles (`validerNouveauCompte`) :

- e-mail normalisé en minuscules, format vérifié, **unique** (comparaison insensible à la casse) ;
- le rôle **admin ne s'attribue pas depuis l'app** : un compte administrateur se crée dans Airtable, par l'administratrice ;
- fin d'accès non passée ;
- statut « Actif » à la création.

L'invitation est un e-mail qui renvoie à la page de connexion, **sans jeton** (un lien magique expire en 15 minutes) : la personne y saisit son adresse et reçoit son lien de connexion. Si l'envoi échoue (SMTP absent ou en erreur), le compte est créé quand même et l'écran le dit ; il suffit alors de communiquer l'adresse de l'app.

## Modification

Nom, organisation, rôle, statut (Actif, Suspendu), fin d'accès. L'e-mail ne se modifie pas (c'est l'identifiant de session) : pour changer d'adresse, créer un nouveau compte et suspendre l'ancien.

Refusés (`validerModification`) :

- la modification de **son propre compte** (pas de verrouillage involontaire) ;
- la modification d'un **compte admin** (pas d'élévation ni de rétrogradation depuis l'app) ;
- l'attribution du rôle admin ;
- une fin d'accès passée, sauf si elle est inchangée (compte déjà expiré qu'on suspend, par exemple) ;
- une modification sans changement.

Suspendre ou fixer une fin d'accès passée prend effet **à la requête suivante** de la personne : `getCurrentUser` relit statut et fin d'accès dans Airtable à chaque requête.

Il n'y a pas de suppression depuis l'app : on suspend. La fiche reste pour la traçabilité des saisies signées (« Saisi par »).

Une personne dont le compte est suspendu ou dont la fin d'accès est passée ne reçoit pas de lien de connexion. Elle reçoit à la place un e-mail « Accès suspendu » l'invitant à se rapprocher de l'administratrice (`sendAccesFermeEmail`, décision du 09/12/2026). L'écran de connexion affiche le même message pour tous : il ne révèle pas si une adresse est connue ou suspendue. Une mention permanente sous le formulaire renvoie vers l'administratrice. L'e-mail ne contient ni nom ni coordonnées en dur.

## Traçabilité

Champ **Historique du compte** (`fldTwXdjBq2dyNsMb`, table UTILISATEURS), rempli par l'app seulement, une ligne ajoutée par opération, jamais réécrit :

- `09/12/2026, compte créé par C. Lacome : rôle prestataire, fin d'accès 31/12/2026, invitation demandée.`
- `09/12/2026, modifié par C. Lacome : Statut Actif → Suspendu.`

L'historique est affiché sur la fiche du compte. Il ne contient que des noms (pas d'e-mail ni de téléphone) ; les journaux serveur ne contiennent que le type d'erreur.

## Code

- Règles pures et testées : `src/lib/comptes.ts`, `src/lib/comptes.test.ts`.
- Accès Airtable : `src/lib/airtable/comptes.ts` (`lireComptes`, `creerCompte`, `modifierCompte`).
- Écrans : `src/app/comptes/page.tsx`, `src/app/comptes/[id]/page.tsx`, `src/app/comptes/CompteForm.tsx`, actions dans `src/app/comptes/actions.ts`.
- Invitation : `sendInvitationEmail` dans `src/lib/auth/mailer.ts` (variables `SMTP_*`).
