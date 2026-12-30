import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPort, draftRead, tableSearch } from './catalog.js';

const connection = { name: 'stock' };
const table = { name: 'Lignes d’été', full: '[dbo].[Lignes d’été]' };

test('une table à clé entière se lit par nouvelles lignes', () => {
  const key = { name: 'Id', quoted: '[Id]', type: 'int', key: true };
  const draft = draftRead(connection, table, [key, { name: 'n', quoted: '[n]', type: 'int' }]);
  assert.equal(draft.query, 'SELECT * FROM [dbo].[Lignes d’été] WHERE [Id] > ? ORDER BY [Id]');
  assert.deepEqual([draft.rising, draft.column, draft.name, draft.sourcetype], [true, 'Id', 'Lignes_d_e_te', 'stock:Lignes_d_e_te']);
  assert.equal(draftRead(connection, table, [{ ...key, type: 'NUMBER(9)' }]).rising, true);
  assert.equal(draftRead(connection, table, [{ ...key, type: 'NUMBER(9,2)' }]).rising, false);
  // Clé double, texte ou absente : rien ne garantit l'ordre des nouvelles lignes.
  for (const columns of [[key, { ...key, name: 'b' }], [{ ...key, type: 'uuid' }], []]) {
    const all = draftRead(connection, table, columns);
    assert.deepEqual([all.rising, all.query], [false, 'SELECT * FROM [dbo].[Lignes d’été]']);
  }
});

test('la recherche garde les guillemets de la table', () => {
  assert.equal(tableSearch(connection, { full: 'public."Été"' }), '| dbxquery connection="stock" query="SELECT * FROM public.\\"Été\\"" | head 100');
});

test('le port par défaut suit le type et le chiffrement', () => {
  assert.deepEqual(['postgres', 'generic_mssql', 'mssql', 'clickhouse'].map((t) => defaultPort(t, false)), [5432, 1433, 1433, 8123]);
  assert.deepEqual(['postgres', 'clickhouse', 'oracle', 'oracle_service'].map((t) => defaultPort(t, true)), [5432, 8443, 2484, 2484]);
  assert.equal(defaultPort('oracle', false), 1521);
});
