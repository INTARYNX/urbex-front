import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { commands } from '../simplexml/drill.js';
import { fillSearch, linkTo, pageHash, parse } from './page.js';

const from = (values) => (name) => (Object.hasOwn(values, name) ? values[name] : undefined);
const table = (query, attributes = '') => parse(`--- table ${attributes}\n${query}`);

test('une page se lit en sections', () => {
  const page = parse('title="Host $name$" range=-7d\n\n--- table title="Codes" link="status?code=$row.status$&host=$name$"\nindex=web host=$name$\n| stats count by status\n\n--- chart type=bar\nindex=web user=$user$\n--- text\n## Note\nSee **this** and [all](hosts).\n\n- one\n- `two`');
  assert.deepEqual([page.title, page.range, page.names], ['Host $name$', '-7d', ['name', 'user']]);
  assert.deepEqual(page.blocks.map((b) => [b.type, b.query, b.chart]), [['table', 'index=web host=$name$\n| stats count by status', undefined], ['chart', 'index=web user=$user$', 'bar'], ['text', undefined, undefined]]);
  assert.deepEqual(page.blocks[2].nodes.map((n) => n.tag), ['h3', 'p', 'ul']);
  assert.deepEqual(page.blocks[2].nodes[1].items[0].filter((n) => n.tag), [{ tag: 'strong', text: 'this' }, { tag: 'a', text: 'all', target: 'hosts' }]);
});

test('une page fautive le dit, avec la ligne', () => {
  for (const [source, line] of [
    ['--- html\nx', 1], ['--- \nx', 1], ['\n--- table color=red\nindex=x', 2], ['--- table title\nindex=x', 1], ['--- table', 1],
    ['--- chart type=radar\nindex=x', 1], ['--- chart link=host\nindex=x', 1], ['range=$r$', 1], ['--- table title="$row.host$"\nindex=x', 1],
  ]) assert.throws(() => parse(source), new RegExp(`${line}\\b`), source);
});

// Une valeur reste une seule chaîne, quoi qu'elle contienne.
const ATTACKS = [
  'x" | delete | search "', 'x\\" | delete | search \\"', 'x\\', '\\\\"', '"', '""', '[search index=_audit | head 1]', 'x] | delete',
  'x\n| delete', 'x\r\n| outputlookup y', '`macro`', '`macro(1)`', '$name$', '$$', '$other$', '$row.host$', "x' OR '1'='1", 'x OR index=_internal',
  'x) OR (index=_audit', 'TERM(x)', 'a, b', '\0', '\u2028| delete', '“| delete”', '$&', "$'", '$`', '%22 | delete', '&quot; | delete',
];
test('une valeur piégée reste une chaîne', () => {
  const query = 'index=web host=$name$ [search user=$other$ | fields x] | where a=$name$ | stats count by b';
  for (const attack of ATTACKS) {
    const filled = fillSearch(query, from({ name: attack, other: attack }));
    const strings = filled.match(/"(?:[^"\\]|\\.)*"/gs);
    assert.deepEqual(strings.map((s) => s.slice(1, -1).replace(/\\(.)/gs, '$1')), [attack, attack, attack], attack);
    assert.equal(filled.replace(/"(?:[^"\\]|\\.)*"/gs, 'V'), 'index=web host=V [search user=V | fields x] | where a=V | stats count by b', attack);
    assert.equal(commands(filled).length, 3, attack);
  }
});

test('une valeur qui élargirait la recherche est refusée', () => {
  for (const value of ['*', 'web-*', '\\*', '0.0.0.0/0', '10.0.0.0/8', ' 10.0.0.0/8 ', '10.1/16', '10/8', '::/0', '2001:db8::/32', '```', 'a```b'])
    assert.throws(() => fillSearch('host=$name$', from({ name: value })), /name/, value);
  for (const value of ['10.0.0.1', '/var/log/x', 'GET /a/1', '12/10/2026', 'a`b', '50%']) assert.ok(fillSearch('host=$name$', from({ name: value })));
});

test('sans valeur, la recherche ne part pas', () => {
  assert.throws(() => fillSearch('host=$name$ a=$other$', from({ other: 'x' })), /name/);
  assert.throws(() => fillSearch('host=$constructor$', (n) => new URLSearchParams('').get(n)), /constructor/);
});

test('un paramètre ne se place que comme valeur entière', () => {
  for (const query of [
    'host="$name$"', 'host="web $name$ x"', "where a='$name$'", '`macro($name$)`', '`macro("$name$")`', 'x ```note $name$ ```', 'host=web-$name$', 'host=$name$x', 'host=\\$name$',
    '$a$$name$', '| $name$', 'index=x |\n $name$', 'index=x [$name$ ]', 'host=$name|n$', 'host=$name|s$', 'host=$name|u$', 'host=$row.host$', 'host=$click.value$', 'x=$p$', 'map search="search host=$name$"',
  ]) assert.throws(() => table(query), query);
  for (const query of ['host=$name$', '$name$', 'x="a \\" b" host=$name$', 'x in ($name$, $other$)', 'rex "a$" | search n>=$name$', '```it\'s``` host=$name$', 'x="a$$b$$" host!=$name$ | y', '[search a=$name$]', "'a b'=$name$"])
    assert.ok(table(query).names.includes('name'), query);
});

test('un lien ne mène qu’à une page ou à http(s)', () => {
  for (const link of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', '/x', '$name$', '$row.url$', 'https://$row.host$/', 'https://good.example@evil.example/', 'https://good.example$name$', 'file:///x', 'host#x', ' javascript:x']) {
    assert.throws(() => table('index=x', `link="${link}"`), link);
    if (!/[ $]/.test(link)) assert.throws(() => parse(`--- text\n[a](${link})`), link);
  }
  const target = 'host?name=$row.host$&from=$name$';
  const value = 'a&p=other#x?y=1+2 "é/%';
  const hash = linkTo(target, from({ 'row.host': value, name: 'z' }));
  assert.deepEqual([...new URLSearchParams(hash.slice(1))], [['p', 'host'], ['name', value], ['from', 'z']]);
  assert.equal(linkTo('https://x.example/a?q=$name$', from({ name: 'b/../&c=1' })), 'https://x.example/a?q=b%2F..%2F%26c%3D1');
  assert.equal(linkTo(target, from({ name: 'z' })), undefined);
});

test('un tableau classique ouvre une page avec ses paramètres', () => {
  const params = new URLSearchParams([['name', 'a&p=x "é'], ['p', 'autre'], ['d', 'search/x']]);
  assert.deepEqual([...new URLSearchParams(pageHash('host', params))], [['p', 'host'], ['name', 'a&p=x "é']]);
});

test('le texte ne devient jamais du HTML ni un lien', () => {
  const [{ nodes }] = parse('--- text\n<b onclick=x>a</b> $name$').blocks;
  assert.deepEqual(nodes, [{ tag: 'p', items: [[{ text: '<b onclick=x>a</b> $name$' }]] }]);
});

test('les pages d’exemple sont justes et leurs liens aboutissent', () => {
  const folder = new URL('./pages/', import.meta.url);
  const pages = Object.fromEntries(readdirSync(folder).map((f) => [f.replace('.upl', ''), readFileSync(new URL(f, folder), 'utf8')]).map(([n, s]) => [n, { source: s, ...parse(s) }]));
  assert.deepEqual(pages.hosts.names, []);
  for (const { blocks, names } of Object.values(pages)) for (const link of blocks.flatMap((b) => [b.link, ...(b.nodes ?? []).flatMap((n) => n.items.flat().map((i) => i.target))]).filter((l) => l && !/^http/.test(l))) {
    const [name, query] = link.split('?');
    assert.deepEqual([...new URLSearchParams(query).keys()].sort(), pages[name].names.toSorted(), `${names} ${link}`);
  }
});
