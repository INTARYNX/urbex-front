// Modèle : { name, title, filters: [champ], panels: [{ id, title, type, query, earliest, latest, half }] }
// Stocké dans Splunk au format Simple XML, donc ouvrable aussi dans Splunk Web.
import * as splunk from './splunk.js';
import { addTerms, splitPipe } from './requete.js';

const PREFIX = 'front_';
const TAGS = { chart: 'chart', table: 'table', single: 'single', events: 'event' };

export const newId = () => Math.random().toString(36).slice(2, 10);

// « $ » introduit un jeton en Simple XML : il se double dans les textes.
const escape = (s) => s.replaceAll('$', () => '$$');
const unescape = (s) => s.replaceAll('$$', () => '$');

/** Recherche qui liste les valeurs possibles d'un filtre, sur les index utilisés par les panneaux. */
export function choicesQuery(field, panels) {
  const indexes = new Set(panels.flatMap((p) => splitPipe(p.query)[0].match(/\bindex=[\w*-]+/g) ?? []));
  const scope = indexes.size ? `(${[...indexes].join(' OR ')})` : 'index=*';
  return `${scope} | stats count by ${field} | sort - count | head 100`;
}

// Le filtre est une liste déroulante Simple XML : son jeton « q_champ » vaut la condition, ou rien.
function addInput(add, fieldset, field, panels) {
  const input = add(fieldset, 'input', undefined, { type: 'dropdown', token: `flt_${field}`, searchWhenChanged: 'true' });
  add(input, 'label', field);
  add(input, 'choice', 'Tous', { value: '*' });
  add(input, 'default', '*');
  add(input, 'fieldForLabel', field);
  add(input, 'fieldForValue', field);
  const search = add(input, 'search');
  add(search, 'query', escape(choicesQuery(field, panels)));
  add(search, 'earliest', '-7d');
  add(search, 'latest', 'now');
  add(add(input, 'change'), 'eval', `if($value$="*", "", "${field}=\\"".$value$."\\"")`, { token: `q_${field}` });
}

export function toXml({ title, filters = [], panels }) {
  const doc = document.implementation.createDocument(null, 'dashboard');
  const add = (parent, tag, text, attributes = {}) => {
    const node = parent.appendChild(doc.createElement(tag));
    if (text !== undefined) node.textContent = text;
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
    return node;
  };
  doc.documentElement.setAttribute('version', '1.1');
  add(doc.documentElement, 'label', escape(title));
  if (filters.length) {
    const fieldset = add(doc.documentElement, 'fieldset', undefined, { submitButton: 'false', autoRun: 'true' });
    for (const field of filters) addInput(add, fieldset, field, panels);
  }
  const tokens = filters.map((f) => `$q_${f}$`).join(' ');
  let row;
  panels.forEach((p, i) => {
    // Deux panneaux « demi-largeur » consécutifs partagent une ligne.
    if (!(p.half && panels[i - 1]?.half && row.childNodes.length === 1)) row = add(doc.documentElement, 'row');
    const panel = add(row, 'panel');
    add(panel, 'title', escape(p.title));
    const viz = add(panel, TAGS[p.type]);
    const search = add(viz, 'search');
    add(search, 'query', addTerms(escape(p.query), tokens));
    add(search, 'earliest', p.earliest);
    add(search, 'latest', p.latest);
    if (p.type === 'chart') add(viz, 'option', /\btimechart\b/.test(p.query) ? 'line' : 'bar', { name: 'charting.chart' });
    add(viz, 'option', p.half ? 'half' : 'full', { name: 'front.width' });
  });
  return new XMLSerializer().serializeToString(doc);
}

export function fromXml(name, xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const text = (node, selector) => node.querySelector(selector)?.textContent ?? '';
  const panels = [...doc.querySelectorAll('row > panel')].flatMap((panel) => {
    const [type, tag] = Object.entries(TAGS).find(([, t]) => panel.querySelector(`:scope > ${t}`)) ?? [];
    if (!type) return [];
    const viz = panel.querySelector(`:scope > ${tag}`);
    const query = unescape(text(viz, 'search > query').replace(/ ?(?<!\$)\$q_\w+\$(?!\$)/g, '')).trim();
    if (!query) return [];
    return [{
      id: newId(), type, query,
      title: unescape(text(panel, ':scope > title')),
      earliest: text(viz, 'search > earliest') || '-24h',
      latest: text(viz, 'search > latest') || 'now',
      half: text(viz, 'option[name="front.width"]') === 'half',
    }];
  });
  const filters = [...doc.querySelectorAll('fieldset > input[token^="flt_"]')].map((i) => i.getAttribute('token').slice(4));
  return { name, title: unescape(text(doc, 'dashboard > label')) || name, filters, panels };
}

export async function list() {
  const views = await splunk.listViews(PREFIX);
  return views.map((v) => fromXml(v.name, v.xml)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
}

export async function create(title, panels = []) {
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);
  const dashboard = { name: `${PREFIX}${slug}_${newId()}`, title, filters: [], panels };
  await splunk.createView(dashboard.name, toXml(dashboard));
  return dashboard;
}

export const save = (dashboard) => splunk.updateView(dashboard.name, toXml(dashboard));
export const remove = (name) => splunk.deleteView(name);

/** Relit le tableau avant d'ajouter, pour ne pas écraser une modification faite ailleurs. */
export async function addPanel(name, panel) {
  const dashboard = (await list()).find((d) => d.name === name);
  if (!dashboard) throw new Error('Ce tableau de bord n’existe plus.');
  dashboard.panels.push(panel);
  await save(dashboard);
  return dashboard;
}
