import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { addInput, addRow, duplicate, modernize, moveToRow, newVisual, nodeAt, optionAt, pathOf, remove, setOption, setText, setVisual, step, tokensOf, withPanel, blank, slug, write } from './edit.js';

const { window } = new JSDOM('');
Object.assign(globalThis, { DOMParser: window.DOMParser, XMLSerializer: window.XMLSerializer });
const read = (xml) => new DOMParser().parseFromString(xml, 'text/xml');
const one = (doc, css) => doc.querySelector(css);

const XML = `<form version="1.1" theme="dark" script="a.js">
  <label>T</label>
  <!-- un commentaire -->
  <fieldset submitButton="false">
    <input type="dropdown" token="h"><label>H</label></input>
  </fieldset>
  <row>
    <panel>
      <title>A</title>
      <chart>
        <search><query><![CDATA[index=a x<3 | timechart count]]></query></search>
        <option name="charting.chart">line</option>
        <inconnu a="1">reste</inconnu>
      </chart>
    </panel>
    <panel id="b"><table id="t"><search base="q"><query>stats count by $h$ $perdu$</query></search></table></panel>
  </row>
</form>`;

test('lire puis écrire ne change rien', () => {
  assert.equal(write(read(XML)), XML);
  assert.match(write(read('<?xml version="1.0"?>\n<form/>'), '<?xml version="1.0"?>\n<form/>'), /^<\?xml version="1.0"\?>\n<form\/>$/);
});

test('une modification laisse le reste intact', () => {
  const doc = read(XML);
  const chart = one(doc, 'chart');
  setOption(chart, 'charting.chart', 'area');
  assert.equal(write(doc), XML.replace('>line<', '>area<'));
  setText(one(doc, 'chart > search'), 'query', 'a < b');
  assert.match(write(doc), /<query><!\[CDATA\[a < b\]\]><\/query>/);
  setText(chart, 'title', 'Neuf');
  assert.equal(chart.firstElementChild.tagName, 'title');
  setText(chart, 'title', '');
  setOption(chart, 'charting.chart', '');
  setOption(chart, 'height', '300');
  assert.equal(optionAt(chart, 'height'), '300');
  assert.equal(one(doc, 'inconnu').textContent, 'reste');
});

test('changer d’affichage garde la recherche', () => {
  const doc = read(XML);
  const table = setVisual(one(doc, 'chart'), 'table');
  assert.equal(table.tagName, 'table');
  assert.equal(optionAt(table, 'charting.chart'), '');
  assert.ok(one(table, 'search > query') && one(table, 'inconnu'));
});

test('les panneaux se déplacent d’une ligne à l’autre', () => {
  const order = (doc) => [...doc.querySelectorAll('row')].map((r) => [...r.children].map((p) => p.id || p.querySelector('title')?.textContent).join());
  const doc = read(XML);
  const b = one(doc, '#b');
  assert.ok(step(b, 'left'));
  assert.deepEqual(order(doc), ['b,A']);
  assert.equal(step(b, 'left'), false);
  assert.ok(step(b, 'down'));
  assert.deepEqual(order(doc), ['A', 'b']);
  assert.equal(step(b, 'down'), false);
  assert.ok(step(b, 'up'));
  assert.deepEqual(order(doc), ['A,b']);
  moveToRow(b, one(doc, 'row'));
  assert.deepEqual(order(doc), ['b', 'A']);
  remove(b);
  assert.deepEqual(order(doc), ['A']);
  assert.equal(nodeAt(doc, pathOf(one(doc, 'chart'))), one(doc, 'chart'));
});

test('les nouveaux éléments s’écrivent proprement', () => {
  const doc = read('<dashboard version="1.1">\n  <label>N</label>\n</dashboard>');
  addRow(doc, newVisual(doc, 'chart', { title: 'P', query: 'index=a | timechart count', earliest: '-7d', latest: 'now' }));
  addInput(doc, 'time', 'Temps');
  assert.equal(write(doc), `<form version="1.1">
  <label>N</label>
  <fieldset submitButton="false">
    <input type="time" token="time1" searchWhenChanged="true">
      <label>Temps</label>
      <default>
        <earliest>-24h@h</earliest>
        <latest>now</latest>
      </default>
    </input>
  </fieldset>
  <row>
    <panel>
      <chart>
        <title>P</title>
        <search>
          <query>index=a | timechart count</query>
          <earliest>-7d</earliest>
          <latest>now</latest>
        </search>
        <option name="charting.chart">line</option>
      </chart>
    </panel>
  </row>
</form>`);
  assert.equal(addInput(doc, 'text', 'x').getAttribute('token'), 'field1');
});

test('une copie ne reprend ni identifiant ni jeton', () => {
  const doc = read(XML);
  const copy = duplicate(one(doc, '#b'));
  assert.equal(copy.querySelectorAll('[id]').length + Number(copy.hasAttribute('id')), 0);
  assert.equal(duplicate(one(doc, 'input')).getAttribute('token'), 'h_2');
});

test('les anciennes balises se réécrivent', () => {
  const doc = read('<form><fieldset><input type="dropdown" token="a"><populatingSearch earliest="-1d" fieldForLabel="l" fieldForValue="v">| s</populatingSearch></input></fieldset><row grouping="2,1"><chart><searchString>q1</searchString><earliestTime>-1h</earliestTime></chart><single><searchName>s</searchName></single><table/></row></form>');
  modernize(doc);
  assert.deepEqual([...doc.querySelectorAll('row > panel')].map((p) => p.children.length), [2, 1]);
  assert.equal(one(doc, 'chart > search > query').textContent, 'q1');
  assert.equal(one(doc, 'chart > search > earliest').textContent, '-1h');
  assert.equal(one(doc, 'single > search').getAttribute('ref'), 's');
  assert.equal(one(doc, 'input > search > earliest').textContent, '-1d');
  assert.equal(one(doc, 'input > fieldForValue').textContent, 'v');
  const again = write(doc);
  modernize(doc);
  assert.equal(write(doc), again);
});

test('les jetons sans source se voient', () => {
  const found = tokensOf(read(XML));
  assert.deepEqual(Object.keys(found).sort(), ['h', 'perdu']);
  assert.equal(found.h.set.length, 1);
  assert.equal(found.perdu.set.length, 0);
});

test('un résultat s’ajoute à un tableau existant', () => {
  const xml = withPanel(withPanel(blank('A & B $1'), 'table', { title: 'x', query: 'q <1' }), 'single', { query: 'r' }, true);
  const doc = read(xml);
  assert.equal(one(doc, 'label').textContent, 'A & B $$1');
  assert.deepEqual([...doc.querySelectorAll('row')].map((r) => r.children.length), [2]);
  assert.equal(one(doc, 'table > search > query').textContent, 'q <1');
  assert.equal(slug('Santé du site !'), 'sante_du_site');
});
