import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extensionOf, page, readMessage } from './frame.js';

test('une extension est une page de son application', () => {
  assert.deepEqual(extensionOf('web.status_grid'), { app: 'web', name: 'status_grid', url: '/en-US/static/app/web/extensions/status_grid.html' });
  assert.equal(extensionOf('com.exemple.web.grille').app, 'com.exemple.web');
  for (const id of ['', 'seul', '../x.y', 'a/b.c', 'a.b/c', 'a.', undefined]) assert.equal(extensionOf(id), null, id);
});

test('la politique précède le code de l’extension', () => {
  const html = page('<script>x()</script>', { url: '/en-US/static/app/web/extensions/a.html', origin: 'http://h', bridge: 'PONT', colors: { ink: '#000' } });
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('PONT') && html.indexOf('PONT') < html.indexOf('x()'));
  assert.ok(html.includes("script-src 'unsafe-inline' 'unsafe-eval' http://h/en-US/static/app/web/;"));
  assert.ok(html.indexOf('i18n_register') < html.indexOf('PONT'));
  assert.ok(html.includes('<base href="http://h/en-US/static/app/web/extensions/">'));
});

test('un message du cadre ne garde que ce qui est permis', () => {
  const read = (m) => readMessage(m, { fields: ['host', 'n'], tokens: ['choix'] });
  assert.deepEqual(read({ kind: 'click', row: { host: 'a', n: 3, 'x | delete': '1' }, field: 'x | delete' }), { kind: 'click', row: { host: 'a', n: '3' }, field: 'host' });
  assert.equal(read({ kind: 'click', row: { autre: 1 } }), null);
  assert.deepEqual(read({ kind: 'set', name: 'choix', value: 5 }), { kind: 'set', name: 'choix', value: '5' });
  assert.deepEqual(read({ kind: 'set', name: 'choix' }), { kind: 'set', name: 'choix', value: undefined });
  assert.deepEqual(read({ kind: 'set', name: 'earliest', value: '0' }), { kind: 'refused', text: 'earliest' });
  assert.equal(read({ kind: 'height', value: 1e9 }).value, 2000);
  for (const m of [null, 'x', {}, { kind: 'height', value: 'x' }, { kind: 'autre' }, { kind: 'click', row: null }]) assert.equal(read(m), null);
});
