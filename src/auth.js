// Authentification : mots de passe (scrypt), session signée (HMAC-SHA256) en cookie httpOnly.
// Pas de dépendance externe : tout repose sur node:crypto.

import { scrypt as scryptCb, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const N = 2 ** 15;
const R = 8;
const P = 1;
const LONGUEUR_CLE = 64;
// 128 · N · r octets = 32 Mio pour N=2^15 : au-delà de la limite par défaut de Node (32 Mio).
const MEMOIRE_MAX = 64 * 1024 * 1024;

export async function hacherMotDePasse(motDePasse) {
  const sel = randomBytes(16);
  const cle = await scrypt(motDePasse, sel, LONGUEUR_CLE, { N, r: R, p: P, maxmem: MEMOIRE_MAX });
  return `scrypt$${N}$${R}$${P}$${sel.toString('base64')}$${cle.toString('base64')}`;
}

export async function verifierMotDePasse(motDePasse, stocke) {
  const [algo, n, r, p, selB64, cleB64] = String(stocke ?? '').split('$');
  if (algo !== 'scrypt') return false;
  const attendue = Buffer.from(cleB64, 'base64');
  const calculee = await scrypt(motDePasse, Buffer.from(selB64, 'base64'), attendue.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: MEMOIRE_MAX,
  });
  return attendue.length === calculee.length && timingSafeEqual(attendue, calculee);
}

// Jeton de session : base64url(JSON {sub, exp}) + '.' + HMAC.
export function emettreJeton(sub, secret, dureeHeures, maintenant = Date.now()) {
  const charge = Buffer.from(JSON.stringify({ sub, exp: maintenant + dureeHeures * 3600_000 })).toString('base64url');
  const signature = createHmac('sha256', secret).update(charge).digest('base64url');
  return `${charge}.${signature}`;
}

export function verifierJeton(jeton, secret, maintenant = Date.now()) {
  if (typeof jeton !== 'string') return null;
  const [charge, signature] = jeton.split('.');
  if (!charge || !signature) return null;
  const attendue = createHmac('sha256', secret).update(charge).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(attendue);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let donnees;
  try {
    donnees = JSON.parse(Buffer.from(charge, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!donnees.sub || !(donnees.exp > maintenant)) return null;
  return donnees;
}

export function lireCookie(entete, nom) {
  if (!entete) return null;
  for (const morceau of entete.split(';')) {
    const [k, ...v] = morceau.trim().split('=');
    if (k === nom) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function enTeteCookie(nom, valeur, { secure, maxAgeSecondes }) {
  const attributs = [
    `${nom}=${encodeURIComponent(valeur)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSecondes}`,
  ];
  if (secure) attributs.push('Secure');
  return attributs.join('; ');
}

// Limiteur simple des échecs de connexion, par identifiant (mémoire du processus).
export function creerLimiteur({ max = 5, fenetreMs = 15 * 60_000 } = {}) {
  const echecs = new Map();
  return {
    bloque(cle, maintenant = Date.now()) {
      const e = echecs.get(cle);
      if (!e) return false;
      if (maintenant - e.debut > fenetreMs) { echecs.delete(cle); return false; }
      return e.n >= max;
    },
    echec(cle, maintenant = Date.now()) {
      const e = echecs.get(cle);
      if (!e || maintenant - e.debut > fenetreMs) echecs.set(cle, { debut: maintenant, n: 1 });
      else e.n += 1;
    },
    raz(cle) { echecs.delete(cle); },
  };
}
