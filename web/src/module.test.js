import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { flat, modulesOf, readNav } from './module.js';

globalThis.DOMParser = new JSDOM('').window.DOMParser;

const views = [
  { app: 'm', name: 'live', title: 'Live' },
  { app: 'm', name: 'query', title: 'Query' },
  { app: 'm', name: 'web', title: 'Web', suite: true },
];
const nav = (xml) => readNav(xml, 'm', views);

test('un menu donne ses pages dans leur ordre, et son accueil', () => {
  const m = nav('<nav><view name="web"/><view name="live" default="true"/></nav>');
  assert.deepEqual(m.items.map((i) => i.label), ['Web', 'Live']);
  assert.equal(new URLSearchParams(m.items[0].hash).get('p'), 'm/web');
  assert.equal(new URLSearchParams(m.home.hash).get('d'), 'm/live');
  assert.equal(nav('<nav><view name="query"/><view name="live"/></nav>').home.name, 'query');
});

test('une page inconnue, un menu vide ou illisible ne donnent rien', () => {
  assert.deepEqual(nav('<nav><view name="search" default="true"/><view name="live"/></nav>').home.name, 'live');
  for (const xml of ['<nav><view name="search"/></nav>', '<nav/>', '<nav', '', '<view name="live"/>']) assert.equal(nav(xml), null, xml);
});

test('collections, liens et pages non classées', () => {
  const m = nav('<nav><view name="live"/><collection label="More"><view source="unclassified"/><a href="https://a.example/x">Doc</a><a href="javascript:alert(1)">Non</a><a href="/local">Non</a><collection label="Deep"><view name="web"/></collection></collection><collection label="Empty"><view name="nope"/></collection></nav>');
  assert.deepEqual(m.items.map((i) => i.label), ['Live', 'More']);
  assert.deepEqual(flat(m.items[1].items, 'More').map((g) => [g.label, g.items.map((i) => i.label)]), [['More', ['Query', 'Doc']], ['Deep', ['Web']]]);
  assert.deepEqual(nav('<nav><view source="all" match="QUE"/></nav>').items.map((i) => i.name), ['query']);
});

test('seules les applications visibles et actives font un module', () => {
  const xml = '<nav><view name="live"/></nav>';
  const of = (app, name = 'default') => ({ name, acl: { app }, content: { 'eai:data': xml } });
  const all = ['m', 'off', 'hidden', 'search', 'zeta'].map((app) => ({ app, name: 'live', title: 'Live' }));
  const apps = [
    { name: 'm', content: { label: 'Module', visible: true } },
    { name: 'off', content: { disabled: true } },
    { name: 'hidden', content: { visible: false } },
    { name: 'search', content: { visible: true } },
  ];
  const navs = [of('zeta'), of('m'), of('m', 'other'), of('off'), of('hidden'), of('search'), of('noview')];
  assert.deepEqual(modulesOf(navs, apps, all).map((m) => m.label), ['Module', 'zeta']);
  const twice = [{ app: 'm', name: 'live', title: 'Shared' }, { app: 'm', name: 'live', title: 'Mine', mine: true }];
  assert.deepEqual(modulesOf([of('m')], apps, twice)[0].items.map((i) => i.label), ['Mine']);
});
