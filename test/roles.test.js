import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, PERMISSIONS, can, permissionsDuRole } from '../src/roles.js';

test('admin possède toutes les permissions', () => {
  assert.deepEqual(permissionsDuRole(ROLES.ADMIN).sort(), Object.values(PERMISSIONS).sort());
});

test('le prestataire (SOLREM) consulte les suivis mais ni Contrat ni exports', () => {
  assert.equal(can(ROLES.PRESTATAIRE, PERMISSIONS.CONSULTER_SUIVIS), true);
  assert.equal(can(ROLES.PRESTATAIRE, PERMISSIONS.SAISIR_PASSAGE), true);
  assert.equal(can(ROLES.PRESTATAIRE, PERMISSIONS.CONSULTER_CONTRAT), false);
  assert.equal(can(ROLES.PRESTATAIRE, PERMISSIONS.EXPORTER), false);
  assert.equal(can(ROLES.PRESTATAIRE, PERMISSIONS.GERER_COMPTES), false);
});

test('le pilotage (PENA) voit le Contrat et exporte, sans gérer les comptes', () => {
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.CONSULTER_CONTRAT), true);
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.EXPORTER), true);
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.GERER_COMPTES), false);
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.CORRIGER_SAISIE), false);
});

test('le pilotage peut déposer un bulletin LPL (PASSATION § 5 bis)', () => {
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.DEPOSER_RAPPORT), true);
  assert.equal(can(ROLES.PILOTAGE, PERMISSIONS.VALIDER_PRELEVEMENT), false);
});

test('la lecture seule ne consulte que les suivis', () => {
  assert.deepEqual(permissionsDuRole(ROLES.LECTURE), [PERMISSIONS.CONSULTER_SUIVIS]);
});

test('rôle inconnu ou absent : aucune permission', () => {
  assert.deepEqual(permissionsDuRole('inconnu'), []);
  assert.equal(can(undefined, PERMISSIONS.CONSULTER_SUIVIS), false);
});
