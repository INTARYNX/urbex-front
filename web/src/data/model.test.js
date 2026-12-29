import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as m from './model.js';
import { counts, events, explore, readSummary, step } from './queries.js';

const f = (fieldName, owner, more) => ({ fieldName, owner, type: 'string', ...more });

test('garde seulement ce qui est propre à chaque ensemble', () => {
  const given = {
    modelName: 'Web', objectSummary: {}, objectNameList: [], objects: [
      { objectName: 'A', parentName: 'BaseEvent', lineage: 'A', fields: [f('_time', 'BaseEvent'), f('x', 'A'), f('y', 'A')], constraints: [{ search: 'index=w', owner: 'A' }],
        calculations: [{ owner: 'A', outputFields: [f('is_B', 'A', { type: 'childCount' })] }], objectSearch: 'long' },
      { objectName: 'B', parentName: 'A', lineage: 'A.B', fields: [f('host', 'BaseEvent', { hidden: true }), f('x', 'A'), f('y', 'A', { hidden: true }), f('z', 'A.B')], constraints: [{ search: 'index=w', owner: 'A' }, { search: 'x=1', owner: 'A.B' }],
        calculations: [{ owner: 'A', calculationType: 'GeoIP', outputFields: [f('ville', 'A')] }] },
    ],
  };
  given.objects[0].calculations.push(given.objects[1].calculations[0]);
  const model = m.own(given);
  const [a, b] = model.objects;
  assert.deepEqual(a.fields.map((x) => x.fieldName), ['x', 'y']);
  assert.equal(a.calculations.length, 1);
  assert.deepEqual(b.fields.map((x) => x.fieldName), ['host', 'y', 'z']);
  assert.deepEqual([b.constraints.length, b.calculations.length], [1, 0]);
  assert.ok(!('objectSearch' in a) && !('objectSummary' in model));
  assert.deepEqual(m.own(model), model);

  const set = m.dataset(model, 'B');
  assert.deepEqual([set.kind, set.root, set.path, set.condition], ['events', 'A', 'A.B', 'x=1']);
  const shown = Object.fromEntries(set.fields.map((x) => [x.name, x]));
  assert.deepEqual([shown.x.path, shown.z.path, shown.ville.path, shown.host.path], ['A.x', 'A.B.z', 'A.ville', 'host']);
  assert.ok(shown.host.hidden && !shown.source.hidden);
  assert.deepEqual([shown.y.hidden, shown.y.path, shown.y.own, shown.z.own], [true, 'A.y', false, true]);
  assert.deepEqual(m.tree(model).map((x) => [x.name, x.depth, x.path]), [['A', 0, 'A'], ['B', 1, 'A.B']]);
});

test('une recherche devient une condition et des calculs', () => {
  const r = m.fromSearch('search index=web "a|b" | eval ko=if(status>=500, "a,b", 1), t=bytes/1024 | rex field=uri "^/(?<app>\\w+)/\\"(?<reste>.*)"');
  assert.equal(r.condition, 'index=web "a|b"');
  assert.deepEqual(r.calcs.map((c) => [c.calculationType, c.inputField, c.expression, c.outputFields.map((x) => x.fieldName)]), [
    ['Eval', undefined, 'if(status>=500, "a,b", 1)', ['ko']], ['Eval', undefined, 'bytes/1024', ['t']], ['Rex', 'uri', '^/(?<app>\\w+)/"(?<reste>.*)', ['app', 'reste']],
  ]);
  for (const q of ['index=web | stats count by host', '| tstats count', 'index=a | eval "mon champ"=1', 'index=a | rex mode=sed "s/a/b/"', 'index=a | rex "sans nom"']) assert.deepEqual(m.fromSearch(q), { search: q });
  assert.deepEqual(m.fromSearch('index=a | eval a==1'), { search: 'index=a | eval a==1' });
});

test('un modèle neuf garde les champs choisis, sans doubler les calculs', () => {
  const summary = { status: { count: 2, numeric_count: 2 }, ko: { count: 2, numeric_count: 0 }, user: { count: 1, numeric_count: 0 }, date_hour: {}, _raw: {}, host: {}, punct: {} };
  const model = m.newModel('web', 'Accès', 'index=web | eval ko=1', m.usualFields(summary));
  const [root] = model.objects;
  assert.deepEqual(root.fields.map((x) => [x.fieldName, x.type]), [['status', 'number'], ['user', 'string']]);
  assert.deepEqual([root.parentName, root.constraints[0].search, root.calculations.length], ['BaseEvent', 'index=web', 1]);
  const other = m.newModel('w', 'W', 'index=web | stats count', []).objects[0];
  assert.deepEqual([other.parentName, other.baseSearch, other.constraints], ['BaseSearch', 'index=web | stats count', []]);
});

test('changements d’un modèle', () => {
  const model = m.newModel('web', 'Web', 'index=web', []);
  m.addField(model, 'web', 'status', 'number');
  m.addEval(model, 'web', 'ko', 'number', 'status>=500');
  m.addRegex(model, 'web', 'uri', '(?<a>.)(?<b>.)');
  const child = m.addSubset(model, 'web', 'Échecs', 'status>=400');
  assert.equal(child, 'echecs');
  assert.equal(m.addSubset(model, child, 'Échecs', 'status>=500'), 'echecs_2');
  m.removeField(model, 'web', 'a');
  assert.equal(model.objects[0].calculations.length, 2);
  m.removeField(model, 'web', 'b');
  m.editField(model, 'web', 'ko', { displayName: 'Échec' });
  m.setExpression(model, 'web', 'ko', 'status>=501');
  m.editDataset(model, 'web', { title: 'Site', condition: 'index=site' });
  const set = m.dataset(model, 'echecs_2');
  assert.deepEqual(set.fields.slice(4).map((x) => [x.name, x.title, x.calc?.expression]), [['status', 'status', undefined], ['ko', 'Échec', 'status>=501']]);
  assert.equal(m.dataset(model, 'web').condition, 'index=site');
  m.removeDataset(model, child);
  assert.deepEqual(model.objects.map((o) => o.objectName), ['web']);
});

test('recherches de l’explorateur', () => {
  const model = m.newModel('web', 'Web', 'index=web', [{ name: 'status', type: 'number' }, { name: 'mon champ', type: 'string' }]);
  m.editField(model, 'web', 'status', { displayName: 'Statut' });
  m.addSubset(model, 'web', 'ko', 'status>=500');
  const range = { earliest: '-24h', latest: 'now' };
  const ask = (set, q, label = 'N') => explore('web', m.dataset(model, set), q, { label, range });
  assert.equal(ask('web', { measure: 'count' }), '| tstats count AS "N" from datamodel=web.web');
  assert.equal(ask('ko', { measure: 'avg', field: 'status', by: 'mon champ', limit: 5, filters: [{ field: 'host', value: 'a"b' }, { field: 'status', value: '1', not: true }] }),
    '| tstats avg(web.status) AS "N" from datamodel=web.web where nodename=web.ko host="a\\"b" NOT web.status="1" by "web.mon champ" | rename "web.mon champ" AS "mon champ" | sort 5 -"N"');
  assert.equal(ask('web', { measure: 'count', time: true, by: 'status' }), '| tstats prestats=t count from datamodel=web.web by _time web.status span=15m | timechart span=15m limit=10 count BY web.status');
  assert.equal(ask('web', { measure: 'dc', field: 'status', time: true }), '| tstats prestats=t dc(web.status) from datamodel=web.web by _time span=15m | timechart span=15m dc(web.status) AS "N"');
  const plain = m.newModel('s', 'S', 'index=web | head 5', [{ name: 'k', type: 'string' }]);
  assert.equal(explore('s', m.dataset(plain, 's'), { measure: 'count', by: 'k', filters: [{ field: 'k', value: '1' }] }, { label: 'N', range }), '| datamodel s s flat | search k="1" | stats count AS "N" BY k | sort 10 -"N"');
  assert.equal(events('a-b', { name: 'c' }), '| datamodel "a-b" c flat');
  assert.equal(counts('web', 'web'), '| tstats count from datamodel=web.web by nodename');
});

test('pas de temps et résumé des champs', () => {
  const s = (earliest, latest = 'now') => step({ earliest, latest }, 1e9);
  assert.deepEqual([s('-15m'), s('-60m'), s('-24h@h'), s('-7d'), s('-30d'), s('0'), s('999000000', '999003600'), s('@d')], ['10s', '1m', '15m', '3h', '12h', '1d', '1m', '1d']);
  assert.equal(readSummary([{ field: 'n', count: '9', distinct_count: '500', is_exact: '0', values: '[' }]).fields.n.more, true);
  const r = readSummary([{ field: 'urbex_total', count: '4' }, { field: 'x', count: '1', distinct_count: '1', numeric_count: '1', values: '[{"value":"7","count":1}]' }]);
  assert.deepEqual(r, { total: 4, fields: { x: { name: 'x', filled: 0.25, distinct: 1, more: false, number: true, values: ['7'] } } });
});
