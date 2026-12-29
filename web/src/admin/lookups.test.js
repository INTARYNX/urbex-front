import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, readCsv, replaced, tableName, toCsv, writes } from './lookups.js';

test('un CSV se lit quel que soit son séparateur', () => {
  assert.deepEqual(readCsv('\uFEFFid,nom\r\n1,"a, ""b""\nc"\r\n\r\n2\r\n'), { fields: ['id', 'nom'], rows: [['1', 'a, "b"\nc'], ['2', '']] });
  assert.deepEqual(readCsv('id;montant\n007;1,5').rows, [['007', '1,5']]);
  assert.deepEqual(readCsv('ip\n10.0.0.1').rows, [['10.0.0.1']]);
});

test('un fichier inutilisable est refusé avant l’envoi', () => {
  for (const text of ['', 'a,b\n', 'a,,b\n1,2,3', 'a,a\n1,2', 'a*,b\n1,2', 'a,b\n1,2,3']) assert.throws(() => readCsv(text), Error, text);
});

test('un fichier d’Excel garde ses accents', () => {
  assert.equal(decode(new Uint8Array([0xe9, 0x74, 0xe9])), 'été');
  assert.equal(decode(new TextEncoder().encode('été')), 'été');
  assert.equal(tableName('Liste des Hôtes (2026).CSV'), 'Liste_des_Hotes_2026_.csv');
});

test('rien du fichier ne se lit comme du langage', () => {
  const [{ query, count }] = writes('t.csv', { fields: ['a', 'nom client'], rows: [['x"] | delete `m`;!', 'é']] }, 'd.csv');
  assert.equal(count, 1);
  assert.match(query, /split\("x%22%5D %7C delete %60m%60%3B%21;%C3%A9", "!"\)/);
  assert.match(query, /rename c0 AS "a", c1 AS "nom client" \| outputlookup "t\.csv" \| stats count$/);
});

test('une grande table s’écrit à part, puis remplace l’ancienne d’un coup', () => {
  const w = writes('t.csv', { fields: ['a'], rows: [['1111'], ['2222'], ['3333']] }, 'd.csv', 8);
  assert.deepEqual(w.map((x) => x.count), [1, 1, 1, 3]);
  assert.deepEqual(w.map((x) => /outputlookup (append=t )?"(\w)/.exec(x.query).slice(1)), [[undefined, 'd'], ['append=t ', 'd'], ['append=t ', 'd'], [undefined, 't']]);
});

test('la table remplacée est celle de l’application, sinon la table partagée partout', () => {
  const f = (app, sharing) => ({ name: 't.csv', acl: { app, sharing } });
  assert.equal(replaced([f('a', 'global'), f('b', 'app')], 't.csv', 'b').acl.app, 'b');
  assert.equal(replaced([f('a', 'global')], 't.csv', 'b').acl.app, 'a');
  assert.equal(replaced([f('a', 'app')], 't.csv', 'b'), undefined);
});

test('une table téléchargée se relit à l’identique', () => {
  const rows = [{ a: 'x, "y"\n', b: ' 007' }, { a: '1' }];
  assert.deepEqual(readCsv(toCsv({ fields: ['a', 'b'], rows })), { fields: ['a', 'b'], rows: [['x, "y"\n', ' 007'], ['1', '']] });
});
