// Searches opened by Splunk 10.9 on the same click, except for the place of the filter.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commands, drill, groups } from './drill.js';

const Q1 = 'index=demo host=web* | eval h=host | stats count by h sourcetype';
const Q2 = 'index=demo host=web* | timechart span=1d count by host';
const Q3 = 'index=demo | stats count by host | sort - count | rename host as h';
const row = { h: 'web-02', sourcetype: 'access_combined', count: '2753' };

test('une cellule filtre la première colonne et la sienne', () => {
  const click = { name: 'h', value: 'web-02', name2: 'count', value2: '2753', row };
  assert.equal(drill(Q1, click), 'index=demo host=web* | eval h=host | search h="web-02"');
  assert.equal(drill(Q1, { ...click, name2: 'sourcetype', value2: 'access_combined' }), 'index=demo host=web* | eval h=host | search h="web-02" sourcetype="access_combined"');
  assert.equal(drill(Q1, { ...click, whole: true }), 'index=demo host=web* | eval h=host | search h="web-02" sourcetype="access_combined"');
});

test('une série filtre le champ qui la découpe', () => {
  const click = { name: '_time', value: '1798156800.000', name2: 'web-02', value2: '862', row: {} };
  assert.equal(drill(Q2, click), 'index=demo host=web* host="web-02"');
  assert.equal(drill(Q2, { ...click, name2: 'OTHER' }), 'index=demo host=web*');
  assert.equal(drill(Q2, { ...click, name2: 'NULL' }), 'index=demo host=web* NOT host=*');
  assert.equal(drill('index=demo | timechart count', { ...click, name2: 'count' }), 'index=demo');
});

test('un champ renommé reprend son nom d’origine', () => {
  assert.equal(drill(Q3, { name: 'h', value: 'web-01', name2: 'count', value2: '9', row: { h: 'web-01' } }), 'index=demo host="web-01"');
  assert.equal(drill(Q3, { name: 'result', value: '9', name2: 'result', trellis: { name: 'h', value: 'app-01' } }), 'index=demo host="app-01"');
});

test('une recherche de base et sa suite remontent ensemble', () => {
  const q = 'index=demo | bin _time span=1h | stats count by _time host sourcetype | search host=* | timechart span=6h sum(count) by host limit=4';
  assert.equal(drill(q, { name: '_time', name2: 'web-01', value2: '3', row: {} }), 'index=demo | bin _time span=1h | search host="web-01"');
  const changed = 'index=demo | stats count by host | eval zone=substr(host,1,3) | stats sum(count) as n by zone';
  assert.equal(drill(changed, { name: 'zone', value: 'web', name2: 'n', row: { zone: 'web' } }), 'index=demo | stats count by host | eval zone=substr(host,1,3) | search zone="web"');
});

test('sans agrégat, la valeur cliquée filtre la recherche entière', () => {
  assert.equal(drill('| inputlookup t.csv', { name: 'a', name2: 'b', value2: 'x "y"', row: {} }), '| inputlookup t.csv | search b="x \\"y\\""');
});

test('un mot d’un événement s’ajoute à la recherche', () => {
  assert.equal(drill('index=demo host=web-01', { name: '_raw', name2: '_raw', value2: '10' }), 'index=demo host=web-01 10');
  assert.equal(drill('index=demo | head 5', { name: '_raw', name2: '_raw', value2: 'a b' }), 'index=demo | head 5 | search "a b"');
});

test('les regroupements se lisent', () => {
  assert.deepEqual(groups('stats count, avg(a b) as x by "Nom Long", c'), { rows: ['Nom Long', 'c'] });
  assert.deepEqual(groups('chart count over a by b limit=5'), { rows: ['a'], split: 'b' });
  assert.deepEqual(groups('timechart span=1d sum(x) by host where sum in top5'), { rows: ['_time'], split: 'host' });
  assert.deepEqual(groups('top limit=5 a, b by c'), { rows: ['c', 'a', 'b'] });
  assert.deepEqual(commands('a "x|y" | b [c | d] | `m(1|2)`'), ['a "x|y"', 'b [c | d]', '`m(1|2)`']);
});
