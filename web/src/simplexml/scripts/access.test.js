import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScript } from './access.js';

test('un script factice de Splunk ne compte pas', async (t) => {
  const serve = (body, type = 'application/javascript', status = 200) => (globalThis.fetch = async () => new Response(body, { status, headers: { 'content-type': type } }));
  const before = globalThis.fetch;
  t.after(() => (globalThis.fetch = before));
  serve('/*--fallback--\n This is a placeholder');
  assert.equal(await readScript('/x'), null);
  serve('/* à moi */');
  assert.equal(await readScript('/x'), '/* à moi */');
  serve('<html>', 'text/html', 404);
  assert.equal(await readScript('/x'), null);
});
