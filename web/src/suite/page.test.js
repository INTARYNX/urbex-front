import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { commands } from '../simplexml/drill.js';
import { choices, choose, fillSearch, linkTo, parse as parseSuite, period, placeAt, reader, roles, rows, startOf, suiteHash, toggle } from './page.js';
import { unwrap, wrap } from './view.js';

globalThis.DOMParser = new JSDOM('').window.DOMParser;

const from = (values) => (name) => (Object.hasOwn(values, name) ? values[name] : undefined);
// Une page seule, dont les liens peuvent viser quelques autres.
const others = ['host', 'hosts', 'status'].map((n) => `\n=== ${n}`).join('');
const parse = (blocks) => parseSuite(`=== x\n${blocks}${others}`).pages[0];
const table = (query, attributes = '') => parse(`--- table ${attributes}\n${query}`);

test('une page se lit en sections', () => {
  const page = parseSuite('title="Web" range=-7d\n\n=== a title="Host $name$"\n--- table title="Codes" link="status?code=$row.status$&host=$name$"\nindex=web host=$name$\n| stats count by status\n\n--- chart type=bar\nindex=web user=$user$\n--- text\n## Note\nSee **this** and [all](hosts).\n\n- one\n- `two`\n=== hosts range=-1h\n=== status').pages[0];
  assert.deepEqual([page.title, page.range, page.names], ['Host $name$', '-7d', ['name', 'user']]);
  assert.deepEqual(page.blocks.map((b) => [b.type, b.query, b.chart]), [['table', 'index=web host=$name$\n| stats count by status', undefined], ['chart', 'index=web user=$user$', 'bar'], ['text', undefined, undefined]]);
  assert.deepEqual(page.blocks[2].nodes.map((n) => n.tag), ['h3', 'p', 'ul']);
  assert.deepEqual(page.blocks[2].nodes[1].items[0].filter((n) => n.tag), [{ tag: 'strong', text: 'this' }, { tag: 'a', text: 'all', target: 'hosts' }]);
});

test('une Suite fautive le dit, avec la ligne', () => {
  const p = '=== x\n';
  for (const [source, line] of [
    ['', 1], ['--- table\nindex=x', 1], ['title=x color=red\n=== x', 1], ['range=$r$\n=== x', 1], ['=== x range=rt-5m', 1], ['===', 1], ['=== a.b', 1], ['=== x\n=== x', 2], ['=== x\nindex=y', 1],
    [`${p}--- html\nx`, 2], [`${p}--- \nx`, 2], [`${p}\n--- table color=red\nindex=x`, 3], [`${p}--- table title\nindex=x`, 2], [`${p}--- table`, 2],
    [`${p}--- chart type=radar\nindex=x`, 2], [`${p}--- chart link=x\nindex=x`, 2], [`${p}--- table title="$row.host$"\nindex=x`, 2],
    [`${p}--- table link=absent\nindex=x`, 2], [`${p}--- text\n[a](absent?b=1)`, 2],
  ]) assert.throws(() => parseSuite(source), new RegExp(`${line}\\b`), source);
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
    '$a$$name$', '| $name$', 'index=x |\n $name$', 'index=x [$name$ ]', 'host=$name|n$', 'host=$name|s$', 'host=$name|u$', 'host=$row.host$', 'x=$earliest$', 'x=$page$', 'host=$click.value$', 'x=$p$', 'map search="search host=$name$"',
  ]) assert.throws(() => table(query), query);
  for (const query of ['host=$name$', '$name$', 'x="a \\" b" host=$name$', 'x in ($name$, $other$)', 'rex "a$" | search n>=$name$', '```it\'s``` host=$name$', 'x="a$$b$$" host!=$name$ | y', '[search a=$name$]', "'a b'=$name$"])
    assert.ok(table(query).names.includes('name'), query);
});

test('un lien ne mène qu’à une page ou à http(s)', () => {
  for (const link of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', '/x', '$name$', '$row.url$', 'https://$row.host$/', 'https://good.example@evil.example/', 'https://good.example$name$', 'file:///x', 'host#x', 'host?p=y', 'host?a=1&page=y', ' javascript:x']) {
    assert.throws(() => table('index=x', `link="${link}"`), link);
    if (!/[ $]/.test(link)) assert.throws(() => parse(`--- text\n[a](${link})`), link);
  }
  const target = 'host?name=$row.host$&from=$name$';
  const value = 'a&p=other#x?y=1+2 "é/%';
  const hash = linkTo(target, from({ p: 'search/web', 'row.host': value, name: 'z' }));
  assert.deepEqual([...new URLSearchParams(hash.slice(1))], [['p', 'search/web'], ['page', 'host'], ['name', value], ['from', 'z']]);
  assert.equal(linkTo('https://x.example/a?q=$name$', from({ name: 'b/../&c=1' })), 'https://x.example/a?q=b%2F..%2F%26c%3D1');
  assert.equal(linkTo(target, from({ name: 'z' })), undefined);
});

test('un tableau classique ouvre une Suite avec ses paramètres', () => {
  const params = new URLSearchParams([['page', 'host'], ['name', 'a&p=x "é'], ['p', 'autre'], ['d', 'search/x'], ['earliest', '-7d']]);
  assert.deepEqual([...new URLSearchParams(suiteHash('search', 'web', params))], [['p', 'search/web'], ['page', 'host'], ['name', 'a&p=x "é'], ['earliest', '-7d']]);
});

test('la période suit les liens, sauf avis contraire', () => {
  const here = from({ p: 'a/b', earliest: '-7d@d', latest: '@d' });
  const sent = (target) => Object.fromEntries(new URLSearchParams(linkTo(target, here).slice(1)));
  assert.deepEqual(sent('host'), { p: 'a/b', page: 'host', earliest: '-7d@d', latest: '@d' });
  assert.deepEqual(sent('host?earliest=-1h'), { p: 'a/b', page: 'host', earliest: '-1h' });
  assert.equal(linkTo('https://x.example/', here), 'https://x.example/');
  const page = { range: '-24h' };
  assert.deepEqual(period(page, from({})), { earliest: '-24h', latest: 'now' });
  assert.deepEqual(period(page, here), { earliest: '-7d@d', latest: '@d' });
  assert.deepEqual(period(page, from({ earliest: '1767225600.5' })), { earliest: '1767225600.5', latest: 'now' });
  for (const wrong of ['rt-5m', 'rt', '-7d | delete', '"']) assert.ok(period(page, from({ earliest: wrong })).error, wrong);
});

test('une Suite se range dans une vue classique et en ressort intacte', () => {
  const source = '=== x title="a < b & c"\n--- table\nindex=x "]]>" | eval a="<b>$row.x$</b>" ]]>\n\n';
  const xml = wrap('T & <t>', source);
  assert.equal(unwrap(xml), source);
  assert.equal(new DOMParser().parseFromString(xml, 'text/xml').querySelector('label').textContent, 'T & <t>');
  assert.equal(unwrap('<dashboard><label>urbex-suite</label></dashboard>'), null);
});

test('le texte ne devient jamais du HTML ni un lien', () => {
  const [{ nodes }] = parse('--- text\n<b onclick=x>a</b> $name$').blocks;
  assert.deepEqual(nodes, [{ tag: 'p', items: [[{ text: '<b onclick=x>a</b> $name$' }]] }]);
});

test('la Suite de départ est juste et ses liens donnent les paramètres attendus', () => {
  const { pages } = parseSuite(readFileSync(new URL('./starter.upl', import.meta.url), 'utf8'));
  assert.deepEqual(pages[0].names, []);
  const targets = pages.flatMap(({ blocks }) => blocks.map((b) => b.link).filter(Boolean));
  assert.equal(targets.length, 2);
  for (const link of targets) {
    const [name, query] = link.split('?');
    assert.deepEqual([...new URLSearchParams(query).keys()].sort(), pages.find((p) => p.name === name).names.toSorted(), link);
  }
});

test('un champ se lit, avec sa liste et sa valeur par défaut', () => {
  const page = parse('--- input name=status title="Status" default="*" values="200, 500"\n--- input name=user\n--- input name=host\nindex=x user=$user$ | stats count by host\n--- table\nindex=x status=$status$ user=$user$ host=$host$');
  assert.deepEqual(page.inputs.map((i) => [i.name, i.values, i.uses]), [['status', ['200', '500'], []], ['user', undefined, []], ['host', undefined, ['user']]]);
  assert.deepEqual([page.names, page.blocks.length, [...page.defaults]], [['user', 'host'], 1, [['status', '*']]]);
  for (const wrong of ['', 'name=page', 'name=a.b', 'name=a type=x', 'name=a\nindex=x a=$a$', 'name=a values=1\nindex=x', 'name=a\n--- input name=a', 'name=a\nindex=x host="$b$"', 'name=a\n$b$ x | $c$'])
    assert.throws(() => parse(`--- input ${wrong}`), /\d/, wrong);
});

test('seule la valeur par défaut de l’auteur peut tout prendre', () => {
  const defaults = new Map([['status', '*']]);
  assert.equal(fillSearch('a=$status$', from({ status: '*' }), defaults), 'a="*"');
  assert.throws(() => fillSearch('a=$status$', from({ status: '5*' }), defaults), /status/);
  assert.throws(() => fillSearch('a=$user$', from({ user: '*' }), defaults), /user/);
});

test('un champ sur « tous » ne suit pas un lien', () => {
  const here = (status) => from({ p: 'a/b', status, 'row.host': '*' });
  const sent = (status) => Object.fromEntries(new URLSearchParams(linkTo('host?status=$status$&name=$row.host$', here(status)).slice(1)));
  assert.deepEqual(sent('*'), { p: 'a/b', page: 'host', name: '*' });
  assert.deepEqual(sent('500'), { p: 'a/b', page: 'host', status: '500', name: '*' });
  assert.equal(linkTo('host?status=$status$', from({ p: 'a/b', status: '*' })), '#p=a%2Fb&page=host');
});

test('les choix d’une liste viennent de la première colonne', () => {
  const found = { fields: ['_time', 'label', 'id', 'count'], rows: [{ id: '1', label: 'Un', count: '9' }, { id: '2' }, { id: '1', label: 'Bis' }, { label: 'Vide' }, { id: ['3', '4'], label: 'Trois' }] };
  assert.deepEqual(choices({}, { fields: ['host', 'count'], rows: [{ host: 'a', count: '4' }] }), [{ value: 'a', label: 'a' }]);
  assert.deepEqual(choices({}, found), [{ value: '1', label: 'Un' }, { value: '2', label: '2' }, { value: '3', label: 'Trois' }]);
  assert.deepEqual(choices({ default: '*', values: ['a'] }, null).map((c) => c.value), ['*', 'a']);
  assert.deepEqual(choices({ default: 'a' }, null), []);
});

test('un choix va dans l’adresse et vide les listes qui en dépendent', () => {
  const page = { inputs: [{ name: 'a', default: 'x', uses: ['c'] }, { name: 'b', uses: ['a'] }, { name: 'c', uses: ['b'] }, { name: 'd', uses: [] }], defaults: new Map([['a', 'x']]) };
  const after = (name, value) => choose(page, new URLSearchParams('p=s/t&a=1&b=2&c=3&d=4&earliest=-1h'), page.inputs.find((i) => i.name === name), value);
  assert.equal(after('d', 'é &'), 'p=s%2Ft&a=1&b=2&c=3&earliest=-1h&d=%C3%A9+%26');
  assert.equal(after('a', 'x'), 'p=s%2Ft&d=4&earliest=-1h');
});

const HOSTS = '--- input name=host multiple=yes default="*" values="a,b,c"\n';
test('un champ à plusieurs choix se répète dans l’adresse et devient une liste', () => {
  const page = parse(`${HOSTS}--- table\nindex=x host IN ($host$)`);
  const at = (query) => reader(page, new URLSearchParams(query));
  const filled = (query) => fillSearch(page.blocks[0].query, at(query), page.defaults);
  assert.equal(filled(''), 'index=x host IN ("*")');
  assert.equal(filled('host=a&host=b&host=a'), 'index=x host IN ("a", "b")');
  assert.equal(filled('host=a") | delete&host=b'), 'index=x host IN ("a\\") | delete", "b")');
  assert.throws(() => filled('host=a&host=b*'), /host/);
  assert.equal(at('q2=1&q2=2')('q2'), '1');
  const choice = (value) => choose(page, new URLSearchParams('p=s/t&host=c'), page.inputs[0], value);
  assert.deepEqual([choice(['a', 'b']), choice(['*']), choice([])], ['p=s%2Ft&host=a&host=b', 'p=s%2Ft', 'p=s%2Ft']);
  assert.equal(linkTo('host?h=$host$&x=1', from({ p: 's/t', host: ['a&b', 'c$d$'] })), '#p=s%2Ft&page=host&h=a%26b&h=c%24d%24&x=1');
  assert.equal(linkTo('host?h=$host$', from({ p: 's/t', host: ['*'] })), '#p=s%2Ft&page=host');
  assert.deepEqual([toggle(['*'], 'a', true), toggle(['a'], 'b', true), toggle(['a', 'b'], '*', true), toggle(['a'], 'a', false)], [['a'], ['a', 'b'], ['*'], []]);
});

test('une liste de valeurs ne se place que dans IN (…)', () => {
  for (const query of ['host=$host$', '$host$', 'x IN $host$', '| where like(host, $host$)', 'host IN ($host$ x)', 'x (host=$host$)']) {
    assert.throws(() => parse(`${HOSTS}--- table\nindex=x ${query}`), /3/, query);
    assert.throws(() => parse(`--- table\nindex=x ${query}\n${HOSTS}`), /2/, query);
  }
  for (const query of ['host IN ($host$)', 'NOT host in ( "z", $host$ )', 'host IN (a, $host$, b)', '| where host IN ($host$)']) assert.ok(parse(`${HOSTS}--- table\nindex=x ${query}`), query);
  for (const wrong of ['multiple=yes', 'multiple=no values=a']) assert.throws(() => parse(`--- input name=a ${wrong}`), wrong);
});

test('les blocs vont dans leur onglet, les valeurs uniques côte à côte', () => {
  const page = parse('--- single title="A"\nx\n--- single levels="10,50"\ny\n--- text\nt\n--- tab name=one\n--- table\nindex=$i$\n--- tab name=two title="Two $j$"\n--- map link="host?n=$row.latitude$"\nz');
  assert.deepEqual(rows(page.blocks).map((r) => r.map((b) => b.type)), [['single', 'single'], ['text']]);
  assert.deepEqual(page.tabs.map((t) => [t.name, t.title, t.blocks.map((b) => b.type)]), [['one', 'one', ['table']], ['two', 'Two $j$', ['map']]]);
  assert.deepEqual(page.names, ['i', 'j']);
  for (const wrong of ['tab', 'tab name="a b"', 'tab name=a\nindex=x', 'tab name=a\n--- tab name=a', 'suite\nx', 'page\nx', 'constructor\nx']) assert.throws(() => parse(`--- ${wrong}`), /\d/, wrong);
});

test('une page incluse apporte ses blocs, ses champs et ses paramètres', () => {
  const suite = parseSuite(`=== a title="A"
--- text
t
--- include page=head
--- tab name=one
--- include page=foot
--- table
index=x
=== head title="ignored $z$"
--- input name=host default="*"
--- single
index=x host=$host$ user=$user$
--- include page=foot
=== foot
--- text
[a](a)`);
  const [a, head, foot] = suite.pages;
  assert.deepEqual(a.blocks.map((b) => b.type), ['text', 'single', 'text']);
  assert.deepEqual(a.tabs[0].blocks.map((b) => b.type), ['text', 'table']);
  assert.deepEqual([a.title, a.names, a.inputs.map((i) => i.name), a.defaults.get('host')], ['A', ['user'], ['host'], '*']);
  assert.deepEqual([head.blocks.length, head.names, foot.blocks.length], [2, ['z', 'user'], 1]);
  const wrong = (text, line) => assert.throws(() => parseSuite(text), (e) => e.line === line, text);
  wrong('=== a\n--- include page=a', 2);
  wrong('=== a\n--- include page=b\n=== b\n--- include page=a', 4);
  wrong('=== a\n--- include page=c\n=== b', 2);
  wrong('=== a\n--- include\n=== b', 2);
  wrong('=== a\n--- include page=b\nindex=x\n=== b', 2);
  wrong('=== a\n--- include page=b\n=== b\n--- tab name=t', 2);
  // Une faute dans la page incluse garde sa ligne ; un champ venu deux fois aussi.
  wrong('=== a\n--- include page=b\n=== b\n--- table', 4);
  wrong('=== a\n--- include page=b\n--- include page=b\n=== b\n--- input name=i', 5);
  // Des inclusions en cascade ne débordent pas.
  const twice = Array.from({ length: 40 }, (_, i) => `=== p${i}\n--- include page=p${i + 1}\n--- include page=p${i + 1}`).join('\n');
  assert.throws(() => parseSuite(`${twice}\n=== p40\n--- text\nx`), /blocks/);
  assert.equal(parseSuite(`${twice}\n=== p40`).pages[0].blocks.length, 0);
});

test('les blocs qui ont une largeur se suivent tant qu’ils tiennent', () => {
  const lines = (...widths) => rows(parse(widths.map((w) => `--- ${w.startsWith('single') ? w : `table ${w && `width=${w}`}`}\nx`).join('\n')).blocks).map((r) => r.map((b) => b.width ?? 0));
  assert.deepEqual(lines('1/3', '1/3', '1/3', '1/2', '2/3'), [[4, 4, 4], [6], [8]]);
  assert.deepEqual(lines('1/2', '', '1/2', '1/2'), [[6], [0], [6, 6]]);
  assert.deepEqual(lines('single', 'single', 'single width=1/4', '3/4', 'single'), [[0, 0], [3, 9], [0]]);
  for (const wrong of ['1/5', '50%', '1', 'constructor', '2/2']) assert.throws(() => lines(wrong), /1/, wrong);
});

test('une extension cite son application, ses options et les champs qu’elle change', () => {
  const text = (more) => `--- input name=host\n--- extension name=web.grid ${more}\nindex=x host=$host$`;
  const [block] = parse(text('options="max=100, note=$autre$" sets="host" height=200 width=1/2')).blocks;
  assert.deepEqual([block.extension, block.options, block.sets, block.height, block.uses], ['web.grid', [['max', '100'], ['note', '$autre$']], ['host'], 200, ['host', 'autre']]);
  for (const wrong of ['sets="autre"', 'options="max"', 'height=x']) assert.throws(() => parse(text(wrong)), Error, wrong);
  assert.throws(() => parse('--- extension name=grid\nindex=x'), /2/);
});

test('une liste prend ses colonnes par leur nom, sinon dans l’ordre', () => {
  assert.deepEqual(roles(['host', 'count', '_cd']), { title: 'host', description: undefined, details: ['count'] });
  assert.deepEqual(roles(['_time', 'description', 'id', 'title']), { title: 'title', description: 'description', details: ['_time', 'id'] });
  assert.deepEqual(roles(['description', 'host']), { title: 'host', description: 'description', details: [] });
  assert.deepEqual(roles(['description']), { title: 'description', description: undefined, details: [] });
  const [block] = parse('--- list title="Hosts" width=1/2 link="host?n=$row.host$"\nindex=x host=$h$').blocks;
  assert.deepEqual([block.type, block.width, block.link, block.uses], ['list', 6, 'host?n=$row.host$', ['h']]);
  assert.throws(() => parse('--- list'), /2/);
});

test('un bloc qui écrit dit sa table et n’en laisse pas le choix', () => {
  const add = '| makeresults | eval host=$name$, note=$note$ | outputlookup append=true notes.csv';
  const page = parse(`--- write fields="note" button="Add"\n${add}`);
  const [block] = page.blocks;
  assert.deepEqual([block.fields.map((f) => f.name), block.uses, block.target, block.mode, page.names], [['note'], ['name'], 'notes.csv', 'add', ['name']]);
  assert.equal(parse('--- write\n| inputlookup a | outputlookup "a.csv" append=f').blocks[0].mode, 'replace');
  const collect = parse('--- write\n| makeresults | collect sourcetype="my notes" index="notes" marker=a').blocks[0];
  assert.deepEqual([collect.target, collect.mode], ['notes', 'index']);
  assert.equal(parse('--- write\n| makeresults | collect source="x index=a y" index=b').blocks[0].target, 'b');
  for (const [head, query] of [
    ['', '| makeresults'], ['', '| makeresults | outputlookup'], ['', '| makeresults | outputlookup $t$'], ['', '| makeresults | outputlookup a.csv | table x'],
    ['', '| makeresults | outputlookup a.csv | outputlookup b.csv'], ['', '| makeresults | delete | outputlookup b.csv'], ['', '| append [| makeresults | outputlookup a.csv] | outputlookup b.csv'],
    ['', '`m` | outputlookup a.csv'], ['', '| makeresults ```x``` | outputlookup a.csv'], ['', '| makeresults | collect'], ['', '| makeresults | collect source=a'], ['', '| makeresults | collect index=a index=b'], ['', '| makeresults | collect index=$i$'], ['', '| makeresults | collect index=_audit'], ['', '| makeresults | collect index=a testmode=t'],
    ['', '| makeresults | collect index=a source=$i$'], ['', '| makeresults | collect index=a | outputlookup b.csv'], ['', '| makeresults | collect source="x index=a"'], ['', '| makeresults | outputlookup append=$a$ a.csv'],
    ['fields=note', '| makeresults | outputlookup a.csv'], ['fields="note,note"', add], ['fields="page"', add], ['fields=note link=x', add], ['', ''],
  ]) assert.throws(() => parse(`--- write ${head}\n${query}`), /\d/, `${head} ${query}`);
  assert.throws(() => parse(`--- write fields=note\n${add}\n--- input name=note`), /note/);
});

test('un champ écrit peut se choisir dans une liste', () => {
  const write = '--- write fields="status,owner,note"\n| makeresults | eval s=$status$, o=$owner$, n=$note$ | outputlookup a.csv\n';
  const page = parse(`${write}--- field name=status title="Status" values="open, handled" default=open\n--- field name=owner\n| inputlookup team.csv | search region=$region$ | fields user`);
  const [{ fields, uses }] = page.blocks;
  assert.equal(page.blocks.length, 1);
  assert.deepEqual(choices(fields[0]).map((c) => c.value), ['open', 'handled']);
  assert.deepEqual([fields[0].default, fields[1].uses, fields[2].query, uses, page.names], ['open', ['region'], undefined, ['region'], ['region']]);
  for (const wrong of [
    '--- field name=status values=a', `${write}--- field name=absent`, `${write}--- field`, `${write}--- text\nx\n--- field name=status`, `${write}--- field name=note\n--- field name=note`,
    `${write}--- field name=status values=a\nindex=x`, `${write}--- field name=status values=a default=b`, `${write}--- field name=status default="*"\nindex=x`, `${write}--- field name=owner\nindex=x a=$status$`,
  ]) assert.throws(() => parse(wrong), /\d/, wrong);
});

test('une valeur écrite par eval peut contenir une étoile', () => {
  const get = from({ note: '10.0.0.0/8 * "x"' });
  assert.equal(fillSearch('| makeresults | eval note=$note$ | outputlookup a', get), '| makeresults | eval note="10.0.0.0/8 * \\"x\\"" | outputlookup a');
  for (const query of ['eval note=$note$', '| makeresults | eval a=$note$ | search b=$note$', '| makeresults | eval a=[search b=$note$]']) assert.throws(() => fillSearch(query, get), /note/, query);
  assert.throws(() => fillSearch('| makeresults | eval note=$note$', from({ note: 'a```b' })), /note/);
});

test('les seuils vont du vert au rouge, ou l’inverse', () => {
  const levels = (text) => parse(`--- single levels="${text}"\nx`).blocks[0].levels;
  assert.deepEqual(levels('10,50'), { steps: [10, 50], colors: ['0x53a051', '0xf8be34', '0xdc4e41'], down: false });
  assert.deepEqual(levels('99,95'), { steps: [95, 99], colors: ['0xdc4e41', '0xf8be34', '0x53a051'], down: true });
  assert.equal(levels('5').colors.length, 2);
  for (const wrong of ['a', '1,,2', '1,3,2', '1,1', '1,2,3,4']) assert.throws(() => levels(wrong), wrong);
});

test('le curseur désigne une page et un onglet du texte', () => {
  const text = 'title=x\n=== a-b title="A"\n--- table\nx\n--- tab title="T" name="un"\n--- table\ny\n===  a\n--- text\nz';
  const at = (word) => placeAt(text, text.indexOf(word));
  assert.deepEqual([at('title=x'), at('=== a-b'), at('x\n---'), at('y\n'), at('z')], [{}, { page: 'a-b', tab: undefined }, { page: 'a-b', tab: undefined }, { page: 'a-b', tab: 'un' }, { page: 'a', tab: undefined }]);
  assert.deepEqual([startOf(text, 'a'), startOf(text, 'a-b'), startOf(text, 'absent')], [text.indexOf('===  a'), 8, 0]);
  assert.throws(() => parseSuite('=== x\n--- html\n'), { line: 2 });
});
