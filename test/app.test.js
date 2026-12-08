import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { hacherMotDePasse } from '../src/auth.js';
import { creerCompte, enregistrerComptes } from '../src/users.js';

const MDP = 'Mot-de-passe-de-test-42';
let dossier;
let serveur;
let base;

before(async () => {
  dossier = await mkdtemp(join(tmpdir(), 'pena-test-'));
  const usersFile = join(dossier, 'users.json');
  const hash = await hacherMotDePasse(MDP);
  await enregistrerComptes(usersFile, [
    creerCompte({ identifiant: 'admin.test', nom: 'Admin Test', role: 'admin', passwordHash: hash }),
    creerCompte({ identifiant: 'solrem.test', nom: 'Prestataire Test', organisation: 'SOLREM', role: 'prestataire', passwordHash: hash }),
    creerCompte({ identifiant: 'expire.test', nom: 'Compte expiré', role: 'pilotage', finAcces: '2000-01-01', passwordHash: hash }),
  ]);
  const app = createApp({ sessionSecret: 'y'.repeat(40), sessionHeures: 1, cookieSecure: false, usersFile });
  serveur = app.listen(0);
  await new Promise((r) => serveur.once('listening', r));
  base = `http://127.0.0.1:${serveur.address().port}`;
});

after(async () => {
  serveur.close();
  await rm(dossier, { recursive: true, force: true });
});

async function connexion(identifiant, motDePasse = MDP) {
  const r = await fetch(`${base}/api/connexion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifiant, motDePasse }),
  });
  const cookie = r.headers.get('set-cookie')?.split(';')[0] ?? null;
  return { status: r.status, cookie, corps: await r.json().catch(() => null) };
}

test('santé répond sans authentification', async () => {
  const r = await fetch(`${base}/api/sante`);
  assert.equal(r.status, 200);
});

test('sans session : 401 sur les routes protégées', async () => {
  assert.equal((await fetch(`${base}/api/moi`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/comptes`)).status, 401);
});

test('mauvais mot de passe et compte inconnu : même message 401', async () => {
  const a = await connexion('admin.test', 'mauvais-mot-de-passe');
  const b = await connexion('inconnu.test', MDP);
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.corps.erreur, b.corps.erreur);
});

test('accès expiré : refus même avec le bon mot de passe', async () => {
  assert.equal((await connexion('expire.test')).status, 401);
});

test('cookie de session httpOnly et SameSite=Strict', async () => {
  const r = await fetch(`${base}/api/connexion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifiant: 'admin.test', motDePasse: MDP }),
  });
  const entete = r.headers.get('set-cookie');
  assert.match(entete, /HttpOnly/);
  assert.match(entete, /SameSite=Strict/);
});

test('prestataire : consulte son profil, pas la liste des comptes', async () => {
  const { cookie } = await connexion('solrem.test');
  const moi = await fetch(`${base}/api/moi`, { headers: { Cookie: cookie } });
  assert.equal(moi.status, 200);
  const corps = await moi.json();
  assert.equal(corps.utilisateur.passwordHash, undefined);
  assert.ok(!corps.permissions.includes('gerer_comptes'));
  const admin = await fetch(`${base}/api/admin/comptes`, { headers: { Cookie: cookie } });
  assert.equal(admin.status, 403);
});

test('admin : liste des comptes sans aucun hash de mot de passe', async () => {
  const { cookie } = await connexion('admin.test');
  const r = await fetch(`${base}/api/admin/comptes`, { headers: { Cookie: cookie } });
  assert.equal(r.status, 200);
  const texte = await r.text();
  assert.ok(!texte.includes('passwordHash'));
  assert.ok(!texte.includes('scrypt$'));
  assert.equal(JSON.parse(texte).comptes.length, 3);
});

test('déconnexion : le cookie est effacé', async () => {
  const r = await fetch(`${base}/api/deconnexion`, { method: 'POST' });
  assert.equal(r.status, 204);
  assert.match(r.headers.get('set-cookie'), /Max-Age=0/);
});

test('en-têtes de sécurité présents', async () => {
  const r = await fetch(`${base}/api/sante`);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
});
