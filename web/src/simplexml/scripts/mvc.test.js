import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<div id="t1"><b>x</b></div>');
Object.assign(globalThis, { window, document: window.document });
const { default: $ } = await import('jquery');
const { default: _ } = await import('underscore');
const { default: Backbone } = await import('backbone');
const { createMvc } = await import('./mvc.js');
Backbone.$ = $;

function open(more = {}) {
  const base = { id: 'base', query: 'index=web' };
  const t1 = { kind: 'visual', type: 'table', id: 't1', title: 'Hôtes', options: { count: '5' }, search: { id: '', auto: 't1-search', query: '| sort host' } };
  const hote = { kind: 'input', type: 'text', id: 'input1', token: 'hote', options: {} };
  const board = {
    app: 'web', name: 'vue', user: 'eve', params: new URLSearchParams(), env: { user: 'eve' }, draft: { hote: 'a', 'form.hote': 'a' }, sent: { hote: 'a' },
    changes: {}, renderers: {}, results: new Map(), followed: [],
    get: (n) => (n === 'env:user' ? 'eve' : undefined),
    // Comme une vraie saisie : « form.x » écrit aussi « x ».
    sync(k, v) { if (k === 'form.hote') { if (v === undefined) delete board.draft.hote; else board.draft.hote = `[${v}]`; } },
    submit() { board.sent = { ...board.draft }; },
    ...more,
  };
  const problems = [];
  const model = { searches: [base], inputs: [hote], rows: [{ id: 'row1', panels: [{ id: 'panel1', items: [t1] }] }] };
  const runtime = createMvc({ board, model, $, _, Backbone, report: (t) => problems.push(t) });
  return { board, runtime, base, t1, problems, get: runtime.mvc.Components.get, modules: runtime.modules };
}

test('les jetons du script et ceux du tableau sont les mêmes', () => {
  const { board, runtime, get, modules } = open();
  const seen = [];
  get('default').on('change:hote', (m, v) => seen.push(v));
  get('input1').on('change', (v) => seen.push(`saisie ${v}`));
  get('default').set('form.hote', 'b');
  // Le changement de la saisie se lit tout de suite.
  assert.equal(get('default').get('hote'), '[b]');
  assert.deepEqual(seen.sort(), ['[b]', 'saisie b']);
  assert.equal(get('submitted').get('hote'), 'a');
  modules['splunkjs/mvc/simpleform/formutils'].submitForm();
  assert.equal(get('submitted').get('hote'), '[b]');
  get('submitted').set({ x: ['1', '2'] });
  assert.equal(board.sent.x, '1,2');
  get('submitted').unset('x');
  assert.ok(!('x' in board.sent));
  // Et dans l'autre sens.
  board.draft.y = 'z';
  delete board.draft.hote;
  runtime.pull();
  assert.equal(get('default').get('y'), 'z');
  assert.equal(get('default').has('hote'), false);
  assert.equal(seen.at(-1), undefined);
});

test('une recherche du tableau prévient le script', () => {
  const { runtime, base, get } = open();
  const seen = [];
  get('base').on('search:done', (p) => seen.push(p.content.resultCount));
  get('base').on('search:error', (m) => seen.push(m));
  runtime.search(base, 'start', { sid: '' });
  runtime.search(base, 'done', { sid: 's1', post: '', job: { resultCount: 3 } });
  runtime.search(base, 'error', { sid: '', error: 'raté' });
  assert.deepEqual(seen, [3, 'raté']);
  assert.throws(() => get('base').data('timeline'), /timeline/);
});

test('un élément se règle, se dessine et reçoit les clics', () => {
  const { board, runtime, get, modules } = open();
  const el = get('t1');
  assert.ok(el instanceof modules['splunkjs/mvc/simplexml/element/table']);
  assert.equal(el.$el.find('b').text(), 'x');
  assert.equal(el.managerid, 't1-search');
  el.settings.set({ count: 2 });
  el.settings.unset('title');
  assert.deepEqual(board.changes.t1, { title: '', options: { count: '2' } });

  const Renderer = modules['splunkjs/mvc/tableview'].BaseCellRenderer.extend({ canRender: (c) => c.field === 'host', render: ($td, c) => $td.html(`<i>${c.value}</i>`) });
  el.getVisualization((v) => { v.table.addCellRenderer(new Renderer()); v.table.render(); });
  const [r] = board.renderers.t1;
  assert.ok(r.canRender({ field: 'host' }) && !r.canRender({ field: 'x' }));
  const td = document.createElement('td');
  r.setup($(td), { field: 'host', value: 'web1' });
  assert.equal(td.innerHTML, '<i>web1</i>');

  assert.equal(runtime.click('t1', 'table', { 'click.value': 'a' }, 'host'), false);
  let value;
  el.on('click', (e) => { e.preventDefault(); value = e.data['click.value']; });
  assert.equal(runtime.click('t1', 'table', { 'click.value': 'a' }, 'host'), true);
  assert.equal(value, 'a');
});

test('une recherche du script attend ses jetons, et l’accord pour agir', async () => {
  const asked = [];
  const { get, modules } = open({ permit: async (c) => { asked.push(c); return false; } });
  const Search = modules['splunkjs/mvc/searchmanager'];
  const m = new Search({ id: 'mienne', search: 'index=x host=$absent$ | delete', autostart: 'false' }, { tokens: true });
  assert.equal(get('mienne'), m);
  assert.equal(m.plan(), null);
  get('default').set('absent', 'h1');
  assert.equal(JSON.parse(m.plan())[0], 'index=x host=h1 | delete');
  await m.startSearch();
  assert.deepEqual(asked, ['delete']);
  assert.equal(new Search({ search: 'a $b$ $env:user$', autostart: false }).plan(), JSON.stringify(['a $b$ $env:user$', '', '']));
  assert.throws(() => new modules['splunkjs/mvc/tableview'](), /TableView/);
});
