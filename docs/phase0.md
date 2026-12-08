# Phase 0 – squelette, authentification et rôles

État au 08/12/2026. Objectif (PASSATION.md § 6) : valider la pile, créer le squelette, l'authentification et les rôles.

## 1. Ce qui est fait

| Élément | Fichier |
|---|---|
| Serveur Express 5 (Node 22), en-têtes de sécurité, erreurs sans détail technique | `src/server.js` |
| Configuration par variables d'environnement, aucun secret dans le code | `src/config.js`, `.env.example` |
| Rôles et matrice de permissions (source unique) | `src/roles.js` |
| Mots de passe scrypt, session signée HMAC-SHA256 en cookie httpOnly / SameSite=Strict, limitation des échecs de connexion | `src/auth.js` |
| Comptes (fichier JSON local, écriture atomique), date de fin d'accès | `src/users.js` |
| Création de compte par l'administratrice (mot de passe saisi sans écho) | `src/cli/add-user.js` |
| Écran de connexion (français, cibles ≥ 44 px, libellés explicites) | `public/index.html` |
| Tests automatisés (18, `npm test`) | `test/` |

Routes : `GET /api/sante`, `POST /api/connexion`, `POST /api/deconnexion`, `GET /api/moi`, `GET /api/admin/comptes` (permission `gerer_comptes`).

## 2. Matrice des rôles (PASSATION.md § 3)

| Permission | admin | pilotage | prestataire | lecture |
|---|:-:|:-:|:-:|:-:|
| consulter_suivis | ✔ | ✔ | ✔ | ✔ |
| consulter_contrat | ✔ | ✔ | | |
| exporter | ✔ | ✔ | | |
| saisir_passage, planifier_passage, deposer_rapport | ✔ | | ✔ | |
| valider_prelevement, corriger_saisie, commenter_analyse, gerer_comptes | ✔ | | | |

Les permissions `valider_prelevement`, `corriger_saisie`, `commenter_analyse` sont réservées à l'administratrice (PASSATION § 5 bis et § 4). `deposer_rapport` est ouvert au prestataire et au pilotage dans la passation ; la matrice actuelle ne l'accorde qu'au prestataire et à l'admin : **à confirmer** (voir § 4).

## 3. Décisions techniques provisoires

- **Pile** : Node 22, Express 5, JavaScript ES modules, sans étape de build. Front statique en HTML/CSS/JS.
- **Authentification** : gérée par l'application (pas de service tiers), comptes créés par l'administratrice. Identifiant de connexion choisi, **pas d'adresse e-mail** (RGPD, minimisation).
- **Stockage des comptes** : fichier JSON hors dépôt (`USERS_FILE`, dossier `data/`, ignoré par git). Prévu pour migrer vers la table UTILISATEURS d'Airtable en phase 1 si l'on garde Airtable comme source.
- **Clé Airtable** : pas encore utilisée ; elle restera côté serveur uniquement (phase 1).

## 4. Points à valider (non résolus en phase 0)

1. **Pile de `suivi-pena`** : le dépôt de l'application de suivi n'a pas pu être lu depuis cette session (accès GitHub limité à `christel-cdl/pena-station-rejet2`). La pile ci-dessus est donc **proposée, non alignée** sur `suivi-pena`. À confirmer ou corriger après lecture de ce dépôt (auth, déploiement, accès Airtable).
2. **Droit de dépôt de rapport** (`deposer_rapport`) : pilotage (C. Desforges, S. Recrosio) doit-il pouvoir déposer un bulletin LPL ? PASSATION § 5 bis le prévoit ; la matrice actuelle ne le permet pas.
3. **Hébergement** : VPS Hostinger `srv1102696.hstgr.cloud` (à confirmer), sous-domaine à définir, derrière HTTPS. `COOKIE_SECURE=true` par défaut.
4. **Stockage de la session et des comptes** : mémoire du processus pour le limiteur d'échecs ; un redémarrage le remet à zéro. Acceptable en phase 0, à revoir si plusieurs instances.

## 5. Mise en route locale

```bash
npm install
cp .env.example .env          # puis renseigner SESSION_SECRET (32 caractères minimum)
npm test
npm run user:add -- --identifiant cdesforges --nom "Cédric Desforges" --organisation PENA --role pilotage
npm start
```

## 6. Hors périmètre de la phase 0

Lecture Airtable, calculs de conformité (concentration et flux), écrans métier (Main, Résultats, Efficacité, Flux, Exploitation, Passages), saisie mobile, dépôt de rapports, export PDF. Ces éléments relèvent de la phase 1.

## 7. Contrôles de conformité aux règles de CLAUDE.md

- Aucun e-mail ni téléphone dans le code ni dans les comptes.
- Journaux : seulement la méthode, la route et le type d'erreur ; pas d'identifiant ni de donnée personnelle.
- Mot de passe : scrypt, jamais renvoyé ; le hash n'apparaît dans aucune réponse (testé).
- Message de connexion identique pour compte inconnu, mauvais mot de passe ou accès expiré (testé).
