# Phase 0 – squelette, authentification et rôles

État au 08/12/2026. Pile alignée sur `pena-suivi-app` (décision de Christel Lacome du 08/12/2026, option 1).

## 1. Ce qui est fait

| Élément | Fichier |
|---|---|
| Next.js 16 (App Router), React 19, TypeScript, sortie `standalone` | `next.config.ts`, `tsconfig.json` |
| Authentification par lien magique (jeton 15 min), cookie de session httpOnly contenant seulement l'e-mail | `src/lib/auth/magic-link.ts`, `session.ts`, `src/app/login/`, `src/app/api/auth/callback/` |
| Garde d'accès légère (Edge) ; droits revérifiés côté serveur à chaque requête | `src/proxy.ts`, `session.ts` (`getCurrentUser`) |
| Rôles et matrice de permissions (module pur) | `src/lib/auth/roles.ts` |
| Date de fin d'accès (module pur) | `src/lib/auth/acces.ts` |
| Lecture des utilisateurs : **stub**, renvoie `null` tant que la table UTILISATEURS n'existe pas | `src/lib/airtable/utilisateurs.ts` |
| Envoi du lien par SMTP | `src/lib/auth/mailer.ts` |
| Accueil minimal : nom, rôle, permissions, déconnexion | `src/app/page.tsx` |
| Image Docker, projet hPanel, CI de publication GHCR | `Dockerfile`, `deploy/docker-compose.pena-station.yml`, `.github/workflows/docker-publish.yml` |
| Tests unitaires (9, vitest) | `src/lib/auth/*.test.ts` |

Le squelette Express précédent (mots de passe locaux, fichier JSON) est retiré : il ne suivait pas les conventions de `pena-suivi-app`.

## 2. Matrice des rôles (PASSATION § 3 et § 5 bis)

| Permission | admin | pilotage | prestataire | lecture |
|---|:-:|:-:|:-:|:-:|
| consulter_suivis | ✔ | ✔ | ✔ | ✔ |
| consulter_contrat, exporter | ✔ | ✔ | | |
| saisir_passage, planifier_passage | ✔ | | ✔ | |
| deposer_rapport | ✔ | ✔ | ✔ | |
| valider_prelevement, corriger_saisie, commenter_analyse, gerer_comptes | ✔ | | | |

Le dépôt de rapport est ouvert au pilotage (validé par Christel Lacome le 08/12/2026).

## 3. Décisions

- **Pile** : identique à `pena-suivi-app` (Next.js 16, jose, nodemailer, Airtable, Docker derrière Traefik, déploiement dans hPanel).
- **Authentification** : lien magique par e-mail, sans mot de passe, comme `pena-suivi-app`. Les comptes sont gérés dans Airtable (table UTILISATEURS à créer) : pas d'adresse e-mail hors d'Airtable.
- **Refus par défaut** : tant que `findUtilisateurByEmail` renvoie `null`, aucun lien n'est envoyé et aucune session ne peut être créée.
- **Clé Airtable** : variable `AIRTABLE_PAT`, côté serveur uniquement, jeton limité à la base `appn5Gtbi8ZiiSiLX` (créé par Christel).

## 4. Points à valider

1. **Table UTILISATEURS** créée le 08/12/2026 dans la base `appn5Gtbi8ZiiSiLX` (identifiant `tbl71ipJDEZ6IjBHJ`). Champs : E-mail (principal), Nom, Organisation, Rôle, Statut (Actif / Suspendu), Fin d'accès. Table vide. Unicité de l'e-mail à vérifier dans le code : Airtable ne l'impose pas. Le stub `findUtilisateurByEmail` n'est pas encore branché.
2. **Dépôt `pena-suivi-app`** : désormais privé. Ma session n'y a qu'un accès de lecture (clone réalisé avant le passage en privé) ; à réattacher si je dois le lire à nouveau.
3. **Déploiement** : à faire par Christel dans hPanel, après la première publication de l'image (`main` → GitHub Actions). Variables à renseigner : `STATION_*` (voir le fichier compose).
4. **Limitation des tentatives de connexion** : non implémentée en phase 0 (la suite de `pena-suivi-app` ne la documente pas). À décider.
5. **Hébergement** : VPS Hostinger, sous-domaine `station-pena` (validé le 08/12/2026). Test ultérieur sur Hostinger Web Apps (plan Business, connecté à GitHub) si l'intérêt se confirme : Next.js 16 et les variables d'environnement à vérifier avant tout transfert.

## 5. Mise en route locale

```bash
npm ci
cp .env.example .env     # renseigner AUTH_SECRET (openssl rand -base64 32), APP_URL, SMTP_*
npm test
npm run lint
npm run build
npm run dev
```

## 6. Hors périmètre de la phase 0

Lecture et écriture Airtable (sauf le stub d'utilisateurs), calculs de conformité, écrans métier, saisie mobile, dépôt de rapports, exports PDF. Ces éléments relèvent de la phase 1.
