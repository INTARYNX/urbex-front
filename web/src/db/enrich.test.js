import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addedField, enrichSearch, guess, matchSearch, usable } from './enrich.js';

const table = { name: 'clients', full: 'public.clients' };
const columns = [{ name: 'id', quoted: 'id', key: true }, { name: 'Nom "x"', quoted: '"Nom ""x"""', key: false }, { name: 'ville', quoted: 'ville', key: false }];
const form = { search: 'index=web | ', column: 'id', field: 'client id', added: ['Nom "x"', 'ville'] };

test('le champ commun se devine d’après les noms', () => {
  const one = (fields, t = table, c = columns) => Object.values(guess(t, c, fields)).join('=');
  assert.equal(one(['host', 'client_id']), 'id=client_id');
  assert.equal(one(['clientId', 'id']), 'id=clientId');
  assert.equal(one(['client']), 'id=client');
  assert.equal(one(['host', 'ville']), 'ville=ville');
  assert.equal(one(['host']), 'id=');
  assert.deepEqual(['_time', 'date_hour', 'host', 'punct', 'tag::host'].filter(usable), ['host']);
});

test('la recherche nomme les colonnes sans écraser les champs', () => {
  assert.equal(
    enrichSearch({ name: 'c' }, table, columns, form, ['client id', 'ville']),
    'index=web | dbxlookup connection="c" query="SELECT id, \\"Nom \\"\\"x\\"\\"\\", ville FROM public.clients" "id" AS "client id" OUTPUT "Nom \\"x\\"", "ville" AS "clients_ville"',
  );
  assert.equal(addedField(table, 'ville', []), 'ville');
  assert.match(matchSearch({ name: 'c' }, table, columns, form), /^index=web \| head 1000 \| dbxlookup .*query="SELECT id FROM public.clients" "id" AS "client id" OUTPUT "id" AS "found_row" \| stats .*count\("client id"\) AS filled/);
});
