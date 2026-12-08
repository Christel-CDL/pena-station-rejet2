// Magasin des comptes (phase 0 : fichier JSON local, hors dépôt git).
// Aucune donnée personnelle au-delà du nom, de l'organisation et du rôle :
// pas d'e-mail, pas de téléphone. L'identifiant est un identifiant de connexion choisi par l'admin.
// En phase 1, ce magasin pourra être remplacé par la table UTILISATEURS d'Airtable.

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { ROLE_VALUES } from './roles.js';

export async function chargerComptes(fichier) {
  try {
    const brut = await readFile(fichier, 'utf8');
    return JSON.parse(brut);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

// Écriture atomique : fichier temporaire puis renommage.
export async function enregistrerComptes(fichier, comptes) {
  await mkdir(dirname(fichier), { recursive: true });
  const tmp = `${fichier}.tmp`;
  await writeFile(tmp, JSON.stringify(comptes, null, 2), { mode: 0o600 });
  await rename(tmp, fichier);
}

export function valider(compte) {
  const erreurs = [];
  if (!compte.identifiant || !/^[a-z0-9._-]{3,40}$/.test(compte.identifiant)) {
    erreurs.push('identifiant : 3 à 40 caractères (a-z, 0-9, . _ -)');
  }
  if (!compte.nom || compte.nom.trim().length < 2) erreurs.push('nom requis');
  if (!ROLE_VALUES.includes(compte.role)) erreurs.push('rôle inconnu');
  if (compte.finAcces && Number.isNaN(Date.parse(compte.finAcces))) {
    erreurs.push('date de fin d\'accès invalide');
  }
  return erreurs;
}

export function creerCompte({ identifiant, nom, organisation = '', role, finAcces = null, passwordHash }) {
  return {
    id: randomUUID(),
    identifiant,
    nom,
    organisation,
    role,
    finAcces,
    passwordHash,
    creeLe: new Date().toISOString(),
  };
}

/** Accès actif : pas de date de fin dépassée (date de fin incluse). */
export function accesActif(compte, maintenant = new Date()) {
  if (!compte.finAcces) return true;
  const fin = new Date(compte.finAcces);
  fin.setHours(23, 59, 59, 999);
  return maintenant <= fin;
}

/** Vue d'un compte sans le hash du mot de passe. */
export function vuePublique(compte) {
  const { passwordHash, ...reste } = compte;
  return reste;
}
