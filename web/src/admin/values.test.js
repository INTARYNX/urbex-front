import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, limits, patterns, tighter } from './values.js';

const old = { frozenTimePeriodInSecs: 188697600, maxTotalDataSizeMB: 500000 };

test('seules les limites changées partent', () => {
  // 500 000 Mo s'affiche arrondi : le relire tel quel ne doit rien modifier.
  assert.deepEqual(limits({ days: 2184, gb: 488.28 }, old), {});
  assert.deepEqual(limits({ days: 30, gb: null }, old), { frozenTimePeriodInSecs: 2592000 });
  assert.deepEqual(limits({ days: 0.5, gb: 0.0001 }), { frozenTimePeriodInSecs: 43200, maxTotalDataSizeMB: 1 });
  assert.ok(tighter({ maxTotalDataSizeMB: 10 }, old));
  assert.ok(!tighter({ frozenTimePeriodInSecs: 200000000 }, old));
});

test('un formulaire n’envoie que ses différences', () => {
  const role = { imported_roles: ['user', 'power'], srchFilter: '', capabilities: ['search'] };
  assert.deepEqual(changed({ imported_roles: ['power', 'user'], srchFilter: '', capabilities: [] }, role), { capabilities: '' });
  assert.deepEqual(changed({ name: 'x', srchFilter: '', capabilities: [] }), { name: 'x' });
  assert.deepEqual(patterns(['web', 'main'], ['old*', '*']), ['*', '_*', 'main', 'old*', 'web']);
});
