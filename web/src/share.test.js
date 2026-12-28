import assert from 'node:assert/strict';
import { test } from 'node:test';
import { permissions, rights } from './share.js';

test('une vue privée propose la lecture à tous et l’écriture aux gestionnaires', () => {
  assert.deepEqual(rights({ perms: null }, ['user', 'admin']), { roles: ['admin', 'user'], read: ['*'], write: ['admin'] });
});

test('une vue partagée garde ses droits, même pour un rôle inconnu', () => {
  assert.deepEqual(rights({ perms: { read: ['ventes'], write: [] } }, ['user']), { roles: ['user', 'ventes'], read: ['ventes'], write: [] });
});

test('une liste vide de Splunk n’est pas un rôle sans nom', () => {
  assert.deepEqual(rights({ perms: { read: ['', 'user'], write: [''] } }, ['user']), { roles: ['user'], read: ['user'], write: [] });
});

test('qui modifie lit aussi', () => {
  assert.deepEqual(permissions(['user'], ['power']), { read: ['power', 'user'], write: ['power'] });
  assert.deepEqual(permissions(['*', 'user'], []), { read: ['*'], write: [] });
  assert.deepEqual(permissions([], ['*']), { read: ['*'], write: ['*'] });
});
