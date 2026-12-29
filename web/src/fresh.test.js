import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFresh } from './fresh.js';

test('un fichier d’application se relit au plus tard une minute après son changement', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 600000 });
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url) => seen.push(url));
  await readFresh('/a.js');
  await readFresh('/a.js?v=2');
  t.mock.timers.tick(60000);
  await readFresh('/a.js');
  assert.deepEqual(seen, ['/a.js?_=10', '/a.js?v=2&_=10', '/a.js?_=11']);
});
