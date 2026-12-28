// Lit un tableau de bord classique (Simple XML, version 1.x), anciennes balises comprises.
import { tr } from '../i18n.js';
import { modernize } from './edit.js';

const VISUALS = ['chart', 'table', 'single', 'event', 'map', 'html', 'viz', 'list'];
const EVENTS = ['done', 'progress', 'preview', 'finalized', 'error', 'fail', 'cancelled'];

const children = (node, ...tags) => [...(node?.children ?? [])].filter((c) => tags.includes(c.tagName));
const child = (node, ...tags) => children(node, ...tags)[0];
const textOf = (node, ...tags) => child(node, ...tags)?.textContent.trim();
const yes = (v, fallback = false) => (v === undefined || v === null || v === '' ? fallback : /^(1|true|t|yes)$/i.test(v.trim()));
const gates = (node) => ({ depends: node.getAttribute('depends') ?? '', rejects: node.getAttribute('rejects') ?? '' });

/** « 30s », « 5m », « 1h » ou des secondes ; 0 si absent. */
function seconds(text) {
  const m = (text ?? '').trim().match(/^(\d+)\s*([smhd]?)/);
  return m ? Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]] : 0;
}

/** Actions d'un <change>, <drilldown>, <done>… Un <condition> annule ses voisines. */
export function parseActions(node) {
  const conditions = children(node, 'condition');
  if (conditions.length) {
    return conditions.map((c) => ({
      match: c.getAttribute('match'), value: c.getAttribute('value'), label: c.getAttribute('label'), field: c.getAttribute('field'),
      actions: simpleActions(c),
    }));
  }
  const actions = simpleActions(node);
  return actions.length ? [{ actions }] : [];
}

const simpleActions = (node) => children(node, 'set', 'unset', 'eval', 'link').map((a) => ({
  type: a.tagName,
  token: a.getAttribute('token'),
  text: a.tagName === 'link' ? a.textContent.trim() : a.textContent,
  prefix: a.getAttribute('prefix') ?? '',
  suffix: a.getAttribute('suffix') ?? '',
  target: a.getAttribute('target') ?? '',
}));

const handlers = (node, tags) => children(node, ...tags).map((n) => ({ event: n.tagName, rules: parseActions(n) }));

function parseSearch(node) {
  return {
    id: node.getAttribute('id') ?? '', base: node.getAttribute('base') ?? '', ref: node.getAttribute('ref') ?? '', app: node.getAttribute('app') ?? '',
    annotation: node.getAttribute('type') === 'annotation',
    ...gates(node),
    query: textOf(node, 'query') ?? '', earliest: textOf(node, 'earliest', 'earliestTime'), latest: textOf(node, 'latest', 'latestTime'),
    refresh: seconds(textOf(node, 'refresh')), afterDone: textOf(node, 'refreshType') !== 'interval',
    sampleRatio: Number(textOf(node, 'sampleRatio')) || 1,
    handlers: handlers(node, EVENTS),
  };
}

/** Recherche d'un élément : <search>, ou les balises d'avant Splunk 6.2. */
function searchOf(node, template) {
  const search = children(node, 'search').find((s) => s.getAttribute('type') !== 'annotation');
  if (search) return parseSearch(search);
  const times = { earliest: textOf(node, 'earliestTime', 'earliest'), latest: textOf(node, 'latestTime', 'latest') };
  const make = (fields) => ({ ...parseSearch(node), id: '', depends: '', rejects: '', ...times, ...fields });
  const query = textOf(node, 'searchString', 'searchTemplate');
  if (query) return make({ query });
  const saved = textOf(node, 'searchName');
  if (saved) return make({ ref: saved });
  const post = textOf(node, 'searchPostProcess');
  if (post !== undefined || (template && node.tagName !== 'html')) return make({ base: template ? '@template' : '', query: post ?? '' });
  return null;
}

function parseOptions(node) {
  const options = {};
  for (const o of children(node, 'option')) options[o.getAttribute('name') ?? ''] = o.textContent.trim();
  return options;
}

const parseFormat = (node) => {
  const [palette, scale] = [child(node, 'colorPalette'), child(node, 'scale')];
  const attributes = (n) => (n ? { ...Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])), text: n.textContent.trim() } : null);
  return { type: node.getAttribute('type'), field: node.getAttribute('field') ?? '', palette: attributes(palette), scale: attributes(scale), options: parseOptions(node) };
};

function parseInput(node, submits) {
  const type = node.getAttribute('type') ?? 'text';
  const time = (n) => (n ? { earliest: textOf(n, 'earliest', 'earliestTime') ?? '', latest: textOf(n, 'latest', 'latestTime') ?? '' } : undefined);
  const preset = (n) => (n && !n.children.length ? { preset: n.textContent.trim() } : time(n));
  const initial = (tag) => (type === 'time' ? preset(child(node, tag)) : child(node, tag)?.textContent);
  return {
    kind: 'input', node, type, token: node.getAttribute('token') ?? '', id: node.getAttribute('id') ?? '', ...gates(node),
    label: textOf(node, 'label') ?? '',
    submits: yes(node.getAttribute('searchWhenChanged'), submits),
    default: initial('default') ?? (type === 'text' ? textOf(node, 'seed') : undefined), initial: initial('initialValue'),
    first: yes(textOf(node, 'selectFirstChoice')),
    prefix: child(node, 'prefix')?.textContent ?? '', suffix: child(node, 'suffix')?.textContent ?? '',
    valuePrefix: child(node, 'valuePrefix')?.textContent ?? '', valueSuffix: child(node, 'valueSuffix')?.textContent ?? '',
    delimiter: child(node, 'delimiter')?.textContent ?? ' ',
    choices: children(node, 'choice').map((c) => ({ value: c.getAttribute('value') ?? c.textContent.trim(), label: c.textContent.trim() })),
    custom: yes(textOf(node, 'allowCustomValues')),
    search: searchOf(node) ?? populating(node),
    labelField: textOf(node, 'fieldForLabel') ?? child(node, 'populatingSearch')?.getAttribute('fieldForLabel') ?? '',
    valueField: textOf(node, 'fieldForValue') ?? child(node, 'populatingSearch')?.getAttribute('fieldForValue') ?? '',
    change: children(node, 'change').flatMap(parseActions),
  };
}

function populating(node) {
  const old = child(node, 'populatingSearch');
  if (!old) return null;
  return { ...parseSearch(old), query: old.textContent.trim(), earliest: old.getAttribute('earliest') ?? undefined, latest: old.getAttribute('latest') ?? undefined };
}

function parseElement(node, template) {
  return {
    kind: 'visual', node, type: node.tagName, id: node.getAttribute('id') ?? '', viz: node.getAttribute('type') ?? '', ...gates(node),
    title: textOf(node, 'title') ?? '',
    search: node.tagName === 'html' ? null : searchOf(node, template),
    options: parseOptions(node),
    formats: children(node, 'format').map(parseFormat),
    fields: (textOf(node, 'fields') ?? '').replace(/^\[|\]$|"/g, '').split(',').map((f) => f.trim()).filter(Boolean),
    // Un <drilldown> vide laisse l'action par défaut.
    drilldown: children(node, 'drilldown').flatMap((d) => {
      const rules = parseActions(d);
      const target = d.getAttribute('target');
      if (target) for (const a of rules.flatMap((r) => r.actions)) a.target ||= target;
      return rules;
    }),
    html: node.tagName === 'html' ? { source: new XMLSerializer().serializeToString(node), src: node.getAttribute('src') ?? '' } : null,
  };
}

const content = (node, submits, template) =>
  [...node.children].flatMap((c) => (c.tagName === 'input' ? [parseInput(c, submits)] : VISUALS.includes(c.tagName) ? [parseElement(c, template)] : []));

function parseRow(row, template) {
  const panels = [];
  for (const node of row.children) {
    if (node.tagName === 'panel') {
      panels.push({
        node, id: node.getAttribute('id') ?? '', title: textOf(node, 'title') ?? '', ref: node.getAttribute('ref') ?? '', ...gates(node),
        searches: children(node, 'search').map(parseSearch), items: content(node, true, template),
      });
    } else if (VISUALS.includes(node.tagName)) {
      // Avant les <panel>, chaque élément de la ligne était un panneau.
      panels.push({ id: '', title: '', ref: '', depends: '', rejects: '', searches: [], items: [parseElement(node, template)] });
    }
  }
  // <row grouping="2,1"> réunit des éléments dans un même panneau.
  const grouping = row.getAttribute('grouping')?.split(',').map(Number);
  if (!grouping || grouping.some((n) => !(n > 0))) return panels;
  const out = [];
  for (let i = 0; i < panels.length; ) {
    const group = panels.slice(i, i + (grouping[out.length] ?? 1));
    out.push({ ...group[0], items: group.flatMap((p) => p.items) });
    i += group.length;
  }
  return out;
}

/** Splunk numérote ce qui n'a pas d'`id`, et le CSS d'un tableau vise souvent ces noms. */
function number(inputs, rows) {
  const counts = {};
  const name = (o, kind) => {
    o.id ||= `${kind}${(counts[kind] = (counts[kind] ?? 0) + 1)}`;
    // Un script retrouve ainsi la recherche d'un élément.
    if (o.search && !o.search.id) o.search.auto = `${o.id}-search`;
  };
  for (const i of inputs) name(i, 'input');
  for (const r of rows) {
    name(r, 'row');
    for (const p of r.panels) {
      name(p, 'panel');
      for (const i of p.items) name(i, i.kind === 'input' ? 'input' : i.type === 'html' ? 'content' : 'element');
    }
  }
}

export class NotADashboard extends Error {}

/** `edit` : récrit d'abord les anciennes balises, pour que chaque élément ait son <panel>. */
export function parse(xml, { edit = false } = {}) {
  const doc = new DOMParser().parseFromString(xml.replace(/^[\s\ufeff]+/, ''), 'text/xml');
  const error = doc.querySelector('parsererror');
  if (error) throw new NotADashboard(tr('Invalid XML: {text}', { text: error.textContent.replace(/\s+/g, ' ').slice(0, 200) }));
  const root = doc.documentElement;
  if (!['dashboard', 'form'].includes(root.tagName)) throw new NotADashboard(tr('This file is not a Simple XML dashboard.'));
  if (root.getAttribute('version') === '2') throw new NotADashboard(tr('“Dashboard Studio” dashboard: only classic (Simple XML) dashboards are shown here.'));

  if (edit) modernize(doc);
  const fieldset = child(root, 'fieldset');
  const submitButton = fieldset ? yes(fieldset.getAttribute('submitButton'), true) : false;
  const template = searchOf(root);
  const searches = children(root, 'search').map(parseSearch);
  if (template?.query && !searches.length) searches.push({ ...template, id: '@template' });
  const files = [...new Set(['script', 'stylesheet'].flatMap((a) => (root.getAttribute(a) ?? '').split(',')).map((s) => s.trim()))];
  const inputs = fieldset ? content(fieldset, !submitButton).filter((i) => i.kind === 'input') : [];
  const rows = children(root, 'row').map((r) => ({ id: r.getAttribute('id') ?? '', ...gates(r), panels: parseRow(r, template?.query) }));
  number(inputs, rows);
  return {
    doc, title: textOf(root, 'label') ?? '', description: textOf(root, 'description') ?? '',
    hideTitle: yes(root.getAttribute('hideTitle')), hideFilters: yes(root.getAttribute('hideFilters')), refresh: seconds(root.getAttribute('refresh')),
    init: children(root, 'init').flatMap(parseActions),
    submitButton, autoRun: yes(fieldset?.getAttribute('autoRun')),
    searches, scripts: files.filter((f) => f.endsWith('.js')), stylesheets: files.filter((f) => f.endsWith('.css')), inputs, rows,
  };
}

export const parsePanel = (xml) => {
  const root = new DOMParser().parseFromString(`<row>${xml}</row>`, 'text/xml').documentElement;
  return parseRow(root)[0];
};
