// Serveur de l'application « Station du rejet 2 ». Phase 0 : squelette, connexion, rôles.

import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { lireConfig } from './config.js';
import { can, permissionsDuRole, PERMISSIONS } from './roles.js';
import {
  verifierMotDePasse, emettreJeton, verifierJeton,
  lireCookie, enTeteCookie, creerLimiteur,
} from './auth.js';
import { chargerComptes, accesActif, vuePublique } from './users.js';

const DOSSIER_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const NOM_COOKIE = 'pena_session';

export function createApp(config) {
  const app = express();
  const limiteur = creerLimiteur();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      'Cache-Control': 'no-store',
    });
    next();
  });
  app.use(express.json({ limit: '10kb' }));

  // Charge l'utilisateur de la session à chaque requête ; vérifie que le compte existe encore
  // et que sa date de fin d'accès n'est pas dépassée.
  async function chargerUtilisateur(req) {
    const jeton = lireCookie(req.headers.cookie, NOM_COOKIE);
    const session = verifierJeton(jeton, config.sessionSecret);
    if (!session) return null;
    const comptes = await chargerComptes(config.usersFile);
    const compte = comptes.find((c) => c.id === session.sub);
    if (!compte || !accesActif(compte)) return null;
    return compte;
  }

  function requireAuth() {
    return async (req, res, next) => {
      const utilisateur = await chargerUtilisateur(req);
      if (!utilisateur) return res.status(401).json({ erreur: 'Connexion requise.' });
      req.utilisateur = utilisateur;
      next();
    };
  }

  function requirePermission(permission) {
    return [requireAuth(), (req, res, next) => {
      if (!can(req.utilisateur.role, permission)) {
        return res.status(403).json({ erreur: 'Accès non autorisé pour ce rôle.' });
      }
      next();
    }];
  }

  app.get('/api/sante', (req, res) => res.json({ ok: true }));

  app.post('/api/connexion', async (req, res) => {
    const identifiant = String(req.body?.identifiant ?? '').trim().toLowerCase();
    const motDePasse = String(req.body?.motDePasse ?? '');
    const cle = identifiant || '-';
    // Message identique pour compte inconnu, mauvais mot de passe ou accès expiré.
    const refus = () => res.status(401).json({ erreur: 'Identifiant ou mot de passe incorrect.' });

    if (limiteur.bloque(cle)) {
      return res.status(429).json({ erreur: 'Trop de tentatives. Réessayez dans quelques minutes.' });
    }
    const comptes = await chargerComptes(config.usersFile);
    const compte = comptes.find((c) => c.identifiant === identifiant);
    const ok = compte && await verifierMotDePasse(motDePasse, compte.passwordHash);
    if (!ok || !accesActif(compte)) {
      limiteur.echec(cle);
      return refus();
    }
    limiteur.raz(cle);
    const maxAge = config.sessionHeures * 3600;
    const jeton = emettreJeton(compte.id, config.sessionSecret, config.sessionHeures);
    res.set('Set-Cookie', enTeteCookie(NOM_COOKIE, jeton, { secure: config.cookieSecure, maxAgeSecondes: maxAge }));
    res.json({ utilisateur: vuePublique(compte) });
  });

  app.post('/api/deconnexion', (req, res) => {
    res.set('Set-Cookie', enTeteCookie(NOM_COOKIE, '', { secure: config.cookieSecure, maxAgeSecondes: 0 }));
    res.status(204).end();
  });

  app.get('/api/moi', requireAuth(), (req, res) => {
    res.json({
      utilisateur: vuePublique(req.utilisateur),
      permissions: permissionsDuRole(req.utilisateur.role),
    });
  });

  // Écran Admin : liste des comptes (sans hash). Réservé aux comptes disposant de GERER_COMPTES.
  app.get('/api/admin/comptes', ...requirePermission(PERMISSIONS.GERER_COMPTES), async (req, res) => {
    const comptes = await chargerComptes(config.usersFile);
    res.json({ comptes: comptes.map(vuePublique) });
  });

  app.use(express.static(DOSSIER_PUBLIC, { index: 'index.html', dotfiles: 'ignore' }));

  app.use((req, res) => res.status(404).json({ erreur: 'Introuvable.' }));

  // Gestion d'erreur : pas de détail technique ni de donnée personnelle renvoyé au client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(`[erreur] ${req.method} ${req.path} ${err.name}`);
    res.status(500).json({ erreur: 'Erreur interne.' });
  });

  return app;
}

async function demarrer() {
  const config = lireConfig();
  const app = createApp(config);
  app.listen(config.port, () => {
    console.log(`Station rejet 2 : écoute sur le port ${config.port}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  demarrer().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

