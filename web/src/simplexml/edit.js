// Modifies a Simple XML dashboard without touching what else it contains: everything goes through the document itself.
import { names, substitute } from './tokens.js';

export const VISUALS = ['chart', 'table', 'single', 'event', 'map', 'html'];
export const INPUTS = ['time', 'dropdown', 'text', 'multiselect', 'radio', 'checkbox', 'link'];

export const subs = (node, ...tags) => [...(node?.children ?? [])].filter((c) => tags.includes(c.tagName));
export const sub = (node, ...tags) => subs(node, ...tags)[0];
export const textAt = (node, tag) => sub(node, tag)?.textContent ?? '';
const root = (node) => (node.documentElement ?? node.ownerDocument.documentElement);

// Rank of the tags in their parent, as Splunk writes them.
const ORDER = ['label', 'description', 'init', 'title', 'search', 'fieldset', 'row', 'choice', 'fieldForLabel', 'fieldForValue', 'prefix', 'suffix', 'valuePrefix', 'valueSuffix', 'delimiter',
  'default', 'initialValue', 'selectFirstChoice', 'change', 'query', 'earliest', 'latest', 'sampleRatio', 'refresh', 'refreshType', 'fields', 'option', 'format', 'drilldown'];
const rank = (node) => ORDER.indexOf(node.tagName);

export function write(doc, before = '') {
  const head = before.match(/^\s*(<\?xml[^>]*\?>)\s*/)?.[1];
  const xml = new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '');
  return head ? `${head}\n${xml}` : xml;
}

/** Position of a node, valid after rereading the same text. */
export function pathOf(node) {
  const path = [];
  for (let n = node; n?.parentElement; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
  return path;
}
export const nodeAt = (doc, path) => path?.reduce((n, i) => n?.children[i], doc.documentElement);

// Insertion and removal, with line breaks.
const pad = (node) => { let n = 0; for (let p = node; p.parentElement; p = p.parentElement) n++; return `\n${'  '.repeat(n)}`; };
export function insert(parent, node, before = null) {
  const doc = parent.ownerDocument;
  if (!parent.lastChild || parent.lastChild.nodeType !== 3) parent.append(doc.createTextNode(pad(parent)));
  // Stand after the space that precedes `before`, or before the one that closes the parent.
  parent.insertBefore(node, before ?? parent.lastChild);
  if (before) parent.insertBefore(doc.createTextNode(pad(before)), before);
  else parent.insertBefore(doc.createTextNode(pad(node)), node);
  return node;
}
function detach(node) {
  const space = node.previousSibling;
  if (space?.nodeType === 3 && !space.data.trim()) space.remove();
  node.remove();
  return node;
}
export function remove(node) {
  const parent = node.parentElement;
  detach(node);
  if (parent?.tagName === 'row' && !parent.children.length) detach(parent);
}

/** Creates `<tag attributes>`; `content`: text, or list of nodes. */
export function make(near, tag, attributes = {}, content = '') {
  const node = (near.ownerDocument ?? near).createElement(tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  if (typeof content === 'string') node.textContent = content;
  else for (const c of content) insert(node, c);
  return node;
}

/** Puts a new child in its usual place. */
export function place(parent, node) {
  const r = rank(node);
  return insert(parent, node, r < 0 ? null : [...parent.children].find((c) => rank(c) > r || (rank(c) < 0 && !['option', 'format', 'drilldown', 'change', 'row'].includes(node.tagName))) ?? null);
}

function fill(node, text) {
  const cdata = [...node.childNodes].some((c) => c.nodeType === 4);
  if (cdata && !text.includes(']]>')) node.replaceChildren(node.ownerDocument.createCDATASection(text));
  else node.textContent = text;
}

/** Text of a child; empty, the child disappears unless asked otherwise. */
export function setText(node, tag, text, { keep = false } = {}) {
  const found = sub(node, tag);
  if (!text && !keep) return void (found && remove(found));
  fill(found ?? place(node, make(node, tag)), text);
}
export const setBody = fill;
export const setAttribute = (node, name, value) => (value ? node.setAttribute(name, value) : node.removeAttribute(name));

export const optionAt = (node, name) => subs(node, 'option').find((o) => o.getAttribute('name') === name)?.textContent ?? '';
export function setOption(node, name, value) {
  const found = subs(node, 'option').find((o) => o.getAttribute('name') === name);
  if (value === '') return void (found && remove(found));
  if (found) fill(found, value);
  else place(node, make(node, 'option', { name }, value));
}

export function rename(node, tag) {
  if (node.tagName === tag) return node;
  const next = node.ownerDocument.createElement(tag);
  for (const a of node.attributes) next.setAttribute(a.name, a.value);
  next.append(...node.childNodes);
  node.replaceWith(next);
  return next;
}

export function setVisual(node, type) {
  if (type === 'html' || node.tagName === 'html') {
    const next = newVisual(node, type);
    node.replaceWith(next);
    return next;
  }
  if (type !== 'chart') for (const o of subs(node, 'option')) if (o.getAttribute('name')?.startsWith('charting.')) remove(o);
  return rename(node, type);
}

// New elements.
export function newVisual(near, type, { title = '', query = '', earliest = '-24h@h', latest = 'now' } = {}) {
  if (type === 'html') return make(near, 'html', {}, [make(near, 'p', {}, title || '…')]);
  const search = make(near, 'search', {}, [make(near, 'query', {}, query), make(near, 'earliest', {}, earliest), make(near, 'latest', {}, latest)]);
  const node = make(near, type, {}, [...(title ? [make(near, 'title', {}, title)] : []), search]);
  if (type === 'chart') setOption(node, 'charting.chart', /\btimechart\b/.test(query) ? 'line' : 'column');
  return node;
}

/** New panel, on a new row before `before` (at the end otherwise). */
export function addRow(doc, content, before = null) {
  const top = root(doc);
  const panel = make(doc, 'panel', {}, content ? [content] : []);
  insert(top, make(doc, 'row', {}, [panel]), before);
  reindent(panel.parentElement);
  return panel;
}

/** Adds a panel to the text of a dashboard, on a new row or beside the last one. */
export function withPanel(xml, type, settings, beside = false) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const node = newVisual(doc, type, settings);
  const last = subs(root(doc), 'row').at(-1);
  if (beside && last) reindent(insert(last, make(doc, 'panel', {}, [node])));
  else addRow(doc, node);
  return write(doc, xml);
}

/** Empty dashboard, and the file name drawn from its title. */
export function blank(title) {
  const doc = new DOMParser().parseFromString('<dashboard version="1.1">\n</dashboard>', 'text/xml');
  setText(doc.documentElement, 'label', title.replaceAll('$', () => '$$'));
  return write(doc);
}
export const slug = (title) => title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'dashboard';

export function addInput(doc, type, label) {
  let top = root(doc);
  // A dashboard with inputs is called <form>.
  if (top.tagName === 'dashboard') top = rename(top, 'form');
  const fieldset = sub(top, 'fieldset') ?? place(top, make(doc, 'fieldset', { submitButton: 'false' }));
  const taken = new Set([...doc.querySelectorAll('input')].map((i) => i.getAttribute('token')));
  let n = 1;
  const base = type === 'time' ? 'time' : 'field';
  while (taken.has(`${base}${n}`)) n++;
  const node = make(doc, 'input', { type, token: `${base}${n}`, searchWhenChanged: 'true' }, [make(doc, 'label', {}, label)]);
  if (type === 'time') insert(node, make(doc, 'default', {}, [make(doc, 'earliest', {}, '-24h@h'), make(doc, 'latest', {}, 'now')]));
  else if (type !== 'text') {
    insert(node, make(doc, 'choice', { value: '*' }, '*'));
    insert(node, make(doc, 'default', {}, '*'));
  } else insert(node, make(doc, 'default', {}, '*'));
  insert(fieldset, node);
  reindent(node);
  return node;
}

// Sets the indentation of a new or moved piece again, without touching the texts.
function reindent(node) {
  if (node.tagName === 'html') return;
  const mixed = [...node.childNodes].some((c) => c.nodeType !== 1 && c.nodeType !== 8 && c.data?.trim());
  if (mixed || !node.children.length) return;
  for (const c of [...node.childNodes]) if (c.nodeType === 3) c.remove();
  for (const c of [...node.childNodes]) {
    node.insertBefore(node.ownerDocument.createTextNode(`${pad(node)}  `), c);
    if (c.nodeType === 1) reindent(c);
  }
  node.append(node.ownerDocument.createTextNode(pad(node)));
}

export function duplicate(node) {
  const copy = node.cloneNode(true);
  // An identifier or an input token is only used once.
  for (const n of [copy, ...copy.querySelectorAll('*')]) {
    if (copy.tagName === 'html' || n.closest('html')) continue;
    n.removeAttribute('id');
    if (n.tagName === 'input' && n.hasAttribute('token')) n.setAttribute('token', `${n.getAttribute('token')}_2`);
  }
  insert(node.parentElement, copy, node.nextElementSibling);
  return copy;
}

/** Moves a panel or an element into `parent`, before `before`. */
export function moveTo(node, parent, before = null) {
  if (node === before || node.contains(parent)) return node;
  const from = node.parentElement;
  detach(node);
  insert(parent, node, before);
  reindent(node);
  if (from !== parent && from.tagName === 'row' && !from.children.length) detach(from);
  return node;
}
/** Moves a panel onto a row of its own, before the row `before`. */
export function moveToRow(panel, before = null) {
  const from = panel.parentElement;
  if (from.children.length === 1 && (from === before || from.nextElementSibling === before)) return panel;
  const row = insert(root(panel), make(panel, 'row'), before);
  return moveTo(panel, row);
}

/** One step left, right, up or down; returns false if it is impossible. */
export function step(node, way) {
  const parent = node.parentElement;
  if (way === 'left' || (way === 'up' && node.tagName !== 'panel')) {
    const prev = node.previousElementSibling;
    if (!prev || (rank(prev) !== rank(node) && !VISUALS.includes(prev.tagName) && prev.tagName !== 'input')) return false;
    moveTo(node, parent, prev);
  } else if (way === 'right' || way === 'down' && node.tagName !== 'panel') {
    const next = node.nextElementSibling;
    if (!next) return false;
    moveTo(node, parent, next.nextElementSibling);
  } else {
    // From one row to another; alone on the first or the last, it no longer moves.
    const near = way === 'up' ? parent.previousElementSibling : parent.nextElementSibling;
    const alone = parent.children.length === 1;
    if (near?.tagName === 'row') {
      if (alone) moveTo(node, near);
      else moveToRow(node, way === 'up' ? parent : near);
    } else if (alone) return false;
    else moveToRow(node, way === 'up' ? parent : null);
  }
  return true;
}

/** Rewrites the old tags as Splunk's editor does: <panel> around the elements, <search> for the searches. */
export function modernize(doc) {
  for (const row of subs(root(doc), 'row')) {
    const loose = [...row.children].filter((c) => c.tagName !== 'panel');
    const sizes = row.getAttribute('grouping')?.split(',').map(Number);
    if (loose.length && loose.length === row.children.length) {
      let i = 0, k = 0;
      while (i < loose.length) {
        const n = sizes?.[k++] > 0 ? sizes[k - 1] : 1;
        const group = loose.slice(i, i + n);
        const panel = insert(row, make(row, 'panel'), group[0]);
        for (const g of group) moveTo(g, panel);
        i += n;
      }
    } else for (const c of loose) if ([...VISUALS, 'viz', 'list'].includes(c.tagName)) moveTo(c, insert(row, make(row, 'panel'), c));
    row.removeAttribute('grouping');
  }
  const template = sub(root(doc), 'searchTemplate', 'searchString');
  for (const node of doc.querySelectorAll('panel > *, input')) {
    if (node.tagName === 'html') continue;
    const query = sub(node, 'searchString', 'searchTemplate');
    const saved = sub(node, 'searchName');
    const after = sub(node, 'searchPostProcess');
    const old = sub(node, 'populatingSearch', 'populatingSavedSearch');
    if (!sub(node, 'search') && (query || saved || (after && !template))) {
      const search = make(node, 'search', saved && !query ? { ref: saved.textContent.trim() } : {});
      if (query ?? after) insert(search, make(node, 'query', {}, (query ?? after).textContent.trim()));
      for (const [was, tag] of [['earliestTime', 'earliest'], ['latestTime', 'latest']]) {
        const time = sub(node, was);
        if (!time) continue;
        insert(search, make(node, tag, {}, time.textContent.trim()));
        remove(time);
      }
      for (const n of [query, saved, after]) if (n) remove(n);
      place(node, search);
      reindent(search);
    }
    if (old?.tagName === 'populatingSearch') {
      const search = make(node, 'search', {}, [make(node, 'query', {}, old.textContent.trim())]);
      for (const tag of ['earliest', 'latest']) if (old.getAttribute(tag)) insert(search, make(node, tag, {}, old.getAttribute(tag)));
      for (const tag of ['fieldForLabel', 'fieldForValue']) if (old.getAttribute(tag)) setText(node, tag, old.getAttribute(tag));
      remove(old);
      place(node, search);
      reindent(search);
    }
  }
}

// Supplied by Splunk at the time of the click, of the end of a search or of the input.
const GIVEN = /^(click|row|result|job|trellis|form)\.|^env:|^(value|label|earliest|latest|start|end)$/;

/** Tokens of the dashboard: `{ name: { set: [tags], used: [nodes] } }`. */
export function tokensOf(doc) {
  const out = {};
  const at = (name) => (out[name] ??= { set: [], used: [] });
  for (const node of doc.querySelectorAll('*')) {
    const token = node.getAttribute('token');
    if (token && node.tagName === 'input') {
      if (node.getAttribute('type') === 'time') for (const end of ['earliest', 'latest']) at(`${token}.${end}`).set.push(node);
      else at(token).set.push(node);
    } else if (token && ['set', 'eval'].includes(node.tagName)) at(token.replace(/^form\./, '')).set.push(node);
    const cited = [...names(node.getAttribute('depends')), ...names(node.getAttribute('rejects'))];
    for (const a of node.attributes) if (!['depends', 'rejects', 'token'].includes(a.name)) cited.push(...substitute(a.value, () => undefined).missing);
    const text = [...node.childNodes].filter((c) => c.nodeType === 3 || c.nodeType === 4).map((c) => c.data).join('');
    cited.push(...substitute(text, () => undefined).missing);
    for (const name of new Set(cited)) if (!GIVEN.test(name)) at(name).used.push(node);
  }
  return out;
}
