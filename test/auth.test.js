import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hacherMotDePasse, verifierMotDePasse, emettreJeton, verifierJeton, lireCookie, creerLimiteur } from '../src/auth.js';

const SECRET = 'x'.repeat(40);

test('mot de passe : haché avec sel, vérifié, jamais stocké en clair', async () => {
  const h = await hacherMotDePasse('Mot-de-passe-long-1');
  assert.ok(h.startsWith('scrypt$'));
  assert.ok(!h.includes('Mot-de-passe-long-1'));
  assert.equal(await verifierMotDePasse('Mot-de-passe-long-1', h), true);
  assert.equal(await verifierMotDePasse('autre-mot-de-passe', h), false);
  assert.equal(await verifierMotDePasse('x', undefined), false);
});

test('jeton : aller-retour valide, signature altérée rejetée, expiration respectée', () => {
  const t0 = 1_000_000;
  const jeton = emettreJeton('u1', SECRET, 1, t0);
  assert.equal(verifierJeton(jeton, SECRET, t0 + 1000).sub, 'u1');
  assert.equal(verifierJeton(jeton, 'autre'.repeat(8), t0 + 1000), null);
  assert.equal(verifierJeton(jeton.slice(0, -2) + 'AA', SECRET, t0 + 1000), null);
  assert.equal(verifierJeton(jeton, SECRET, t0 + 3600_000 + 1), null);
  assert.equal(verifierJeton(undefined, SECRET), null);
});

test('cookie : lecture du nom demandé', () => {
  assert.equal(lireCookie('a=1; pena_session=abc%3D; b=2', 'pena_session'), 'abc=');
  assert.equal(lireCookie(undefined, 'pena_session'), null);
});

test('limiteur : bloque après 5 échecs puis se réinitialise', () => {
  const l = creerLimiteur({ max: 5, fenetreMs: 1000 });
  for (let i = 0; i < 5; i++) l.echec('k', 0);
  assert.equal(l.bloque('k', 500), true);
  assert.equal(l.bloque('k', 1500), false);
});
