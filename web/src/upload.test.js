import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { guessSourcetype, queryOf } = await import('./upload.js');

test('le format d’un fichier se devine à son nom', () => {
  const seen = ['ventes.CSV', 'a.b.tsv', 'x.ndjson', 'access.log', 'access_log.1', 'server-2026-12-30.log', 'nginx.error.log', 'notes', '2026.log'].map(guessSourcetype);
  assert.deepEqual(seen, ['csv', 'tsv', '_json', 'access_combined', 'access_combined', 'server', 'nginx_error', 'notes', 'file']);
});

test('la recherche désigne les fichiers versés', () => {
  assert.equal(queryOf([{ name: 'a"b.csv' }], 'main'), 'index="main" source="a\\"b.csv"');
  assert.equal(queryOf([{ name: 'a' }, { name: 'b' }], 'main'), 'index="main" (source="a" OR source="b")');
});
