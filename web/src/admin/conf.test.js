import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pages } from './catalog.js';
import { confChanges, confDraft, isSecret, listed, shortName, shown, tagChanges } from './conf.js';

const def = { fields: [{ key: 'TRUNCATE' }, { key: 'SHOULD_LINEMERGE', type: 'bool' }, { key: 'sslPassword' }], families: [{ prefix: 'EXTRACT-' }] };
const content = { TRUNCATE: '50', SHOULD_LINEMERGE: 'false', sslPassword: '$8$x', 'EXTRACT-a': '(?<x>.)', KV_MODE: 'none', disabled: false, 'eai:acl': null };

test('un formulaire non touché n’envoie rien', () => {
  const draft = confDraft(def, content);
  assert.deepEqual(draft.values, { TRUNCATE: '50', SHOULD_LINEMERGE: '0', sslPassword: '' });
  assert.deepEqual(draft.rows.map((r) => [r.prefix, r.name]), [['EXTRACT-', 'a'], ['', 'KV_MODE']]);
  assert.deepEqual(confChanges(def, content, draft), {});
});

test('seules les clés changées partent, et une clé retirée part vide', () => {
  const draft = confDraft(def, content);
  draft.values.SHOULD_LINEMERGE = '1';
  draft.values.TRUNCATE = '';
  draft.values.sslPassword = 'neuf';
  draft.rows = [{ prefix: 'EXTRACT-', name: 'b', value: '(?<y>.)' }, draft.rows[1], { prefix: '', name: ' ', value: 'x' }];
  assert.deepEqual(confChanges(def, content, draft), { TRUNCATE: '', SHOULD_LINEMERGE: '1', sslPassword: 'neuf', 'EXTRACT-b': '(?<y>.)', 'EXTRACT-a': '' });
});

test('un tag retiré est désactivé', () => {
  assert.deepEqual(tagChanges({ prod: 'enabled', vieux: 'disabled', web: '1', disabled: false }, 'prod, facade'), { facade: 'enabled', web: 'disabled' });
});

test('les secrets, les noms et les pages selon le serveur', () => {
  assert.ok(isSecret('pass4SymmKey') && isSecret('auth_password') && !isSecret('pass4SymmKey_minLength') && !isSecret('useACK'));
  assert.equal(shortName({ prefix: 'tcp-ssl:' }, 'tcp-ssl:6514'), '6514');
  assert.ok(!listed({ prefix: 'tcp-ssl:' }, 'tcp://514'));
  assert.ok(shown({ only: 'urbex' }, { urbex: true }) && !shown({ only: 'urbex' }, { urbex: false }));
  assert.ok(!shown({ when: (v) => v.mode === 'peer' }, {}, { mode: 'manager' }));
});

test('le catalogue est cohérent', () => {
  const ids = pages.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const page of pages) {
    for (const part of [...(page.sections ?? []), ...(page.list ? [page.list] : [])]) {
      assert.ok(part.file, page.id);
      const keys = (part.fields ?? []).map((f) => f.key);
      assert.equal(new Set(keys).size, keys.length, page.id);
      for (const f of part.fields ?? []) assert.ok(f.label && (f.type !== 'select' || f.options?.length || f.from), `${page.id} ${f.key}`);
    }
  }
});
