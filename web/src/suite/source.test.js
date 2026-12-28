import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from './page.js';
import { columns, paint, sections, suggest } from './source.js';

const STARTER = readFileSync(new URL('./starter.upl', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const kinds = (text) => paint(text).filter(([k]) => k);

test('les couleurs ne changent jamais le texte, même faux ou coupé', () => {
  const odd = '=== a title="x $b$ y\n--- table link=a?b=$c$\nx="a\\" | b" `m(1)` ```n $x$\n``` | stats count by x [search y=1 | z ]\n---nope\n--- \n===\n--- nul a=b\n$$ $a.b$ é "\\';
  for (const text of ['', '\n', odd, STARTER, `${STARTER}\r\n${odd}`]) for (let i = 0; i <= text.length; i++) assert.equal(paint(text.slice(0, i)).map(([, t]) => t).join(''), text.slice(0, i));
});

test('chaque morceau a son genre', () => {
  assert.deepEqual(kinds('title="A"\n=== p title="H $n$"\n--- table link=x\nindex=a "b | c" h=$n$ | stats count by h ```| x```'), [
    ['attribute', 'title'], ['string', '"A"'], ['page', '=== p'], ['attribute', 'title'], ['string', '"H '], ['param', '$n$'], ['string', '"'],
    ['component', '--- table'], ['attribute', 'link'], ['string', 'x'], ['field', 'index'], ['string', '"b | c"'], ['field', 'h'], ['param', '$n$'],
    ['pipe', '|'], ['command', 'stats'], ['word', 'by'], ['comment', '```| x```'],
  ]);
  assert.deepEqual(kinds('=== p\n--- tabel\nx'), [['page', '=== p'], ['unknown', '--- tabel']]);
  assert.deepEqual(kinds('=== p\n--- text\na=1 | b $c$'), [['page', '=== p'], ['component', '--- text'], ['param', '$c$']]);
  assert.deepEqual(sections(STARTER).filter((s) => s.kind === 'page').map((s) => s.name), parse(STARTER).pages.map((p) => p.name));
});

// « ¦ » marque le curseur ; rend le texte après la première proposition, ou celle demandée.
const { pages } = parse(STARTER);
const known = { index: ['main', 'web'], host: ['web-01'] };
const at = (text) => suggest(text.replace('¦', ''), text.indexOf('¦'), known, pages);
const labels = (text) => at(text)?.items.map((i) => i.label) ?? null;
const accept = (text, label) => {
  const { start, items } = at(text);
  const item = items.find((i) => i.label === label);
  assert.ok(item, `${label} : ${items.map((i) => i.label)}`);
  const done = text.slice(0, start) + item.insert;
  return `${done.slice(0, done.length - (item.back ?? 0))}¦${done.slice(done.length - (item.back ?? 0))}${text.slice(text.indexOf('¦') + 1)}`;
};

test('l’en-tête propose ses composants, ses attributs et leurs valeurs', () => {
  const p = '=== p\n';
  assert.deepEqual(labels(`${p}--- ta¦`), ['tab', 'table']);
  assert.equal(accept(`${p}--¦\nx`, 'chart'), `${p}--- chart ¦\nx`);
  assert.deepEqual(labels(`${p}--- chart ¦`), ['title', 'type', 'width']);
  assert.deepEqual(labels(`${p}--- chart title="a" ¦\nx`), ['type', 'width']);
  assert.equal(accept(`${p}--- chart ti¦`, 'title'), `${p}--- chart title="¦"`);
  assert.deepEqual(labels(`${p}--- chart type=c¦`), ['column']);
  assert.deepEqual(labels(`${p}--- chart type="¦"`), ['line', 'area', 'column', 'bar', 'pie']);
  assert.equal(accept(`${p}--- chart w¦`, 'width'), `${p}--- chart width=¦`);
  assert.equal(accept(`${p}--- chart width=2¦`, '2/3'), `${p}--- chart width=2/3¦`);
  assert.equal(accept(`${p}--- input m¦`, 'multiple'), `${p}--- input multiple=yes ¦`);
  assert.deepEqual([labels('ti¦'), labels('=== p ra¦'), labels('=== p¦'), labels(`${p}--- nul ¦`), labels(`${p}--- chart title="ti¦"`)], [['title'], ['range'], null, null, null]);
});

test('un lien propose les pages, leurs paramètres et les colonnes', () => {
  const link = (value) => `=== p\n--- input name=q\n--- table link="${value}¦"\nindex=web | stats count as n dc(x) as "y" by host, status | sort - n`;
  assert.deepEqual(labels(link('ho')), ['hosts', 'host']);
  assert.equal(accept(link('ho'), 'host').split('\n')[2], '--- table link="host?name=¦"');
  assert.deepEqual(labels(link('host?')), ['name']);
  assert.deepEqual(labels(link('host?name=')), ['$row.host$', '$row.status$', '$row.n$', '$row.y$', '$q$']);
  assert.equal(accept(link('host?name=$row.s'), '$row.status$').split('\n')[2], '--- table link="host?name=$row.status$¦"');
  assert.deepEqual(labels(link('host?name=$row.host$')), null);
  assert.deepEqual(columns('x | top limit=5 uri'), ['uri', 'count']);
});

test('une recherche propose commandes, champs, valeurs et paramètres', () => {
  const body = (text) => `=== o\n--- input name=other\n=== p\n--- input name=host multiple=yes\n--- table\n${text}\n--- table\nindex=web user=x | stats count by status`;
  assert.deepEqual(labels(body('index=web | st¦')), ['stats', 'streamstats']);
  assert.equal(accept(body('index=w¦'), 'web').split('\n')[5], 'index="web" ¦');
  assert.equal(accept(body('index=web host IN ($¦'), '$host$').split('\n')[5], 'index=web host IN ($host$¦');
  assert.deepEqual(labels(body('index=web host IN ($host$¦')), null);
  assert.deepEqual(labels(body('index=web us¦')), ['user']);
  assert.deepEqual(labels('=== p\n--- text\nst¦'), null);
  assert.deepEqual(labels('=== p\n--- text\n$¦\n--- table\nx=$ab$'), ['$ab$']);
});

test('demandées au clavier, les propositions viennent sans mot commencé', () => {
  const text = '=== p\n--- table\nindex=web user=x | stats count by ';
  assert.equal(suggest(text, text.length, known, pages), null);
  assert.ok(suggest(text, text.length, known, pages, true).items.some((i) => i.label === 'user'));
});

test('aucun endroit d’une Suite ne fait échouer les propositions', () => {
  for (let i = 0; i <= STARTER.length; i++) {
    const found = suggest(STARTER, i, known, pages);
    assert.ok(!found || (found.start >= 0 && found.start <= i && found.items.length), i);
    suggest(STARTER.slice(0, i), i);
  }
});
