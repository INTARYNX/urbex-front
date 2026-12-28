// Une Suite est un texte : des pages « === », faites de blocs « --- », un composant et sa recherche.
//   title="Web" range=-7d
//   === host title="Host $name$"
//   --- table title="Codes" link="status?code=$row.status$"
//   index=web host=$name$ | stats count by status
import { tr } from '../i18n.js';
import { substitute, TOKEN } from '../simplexml/tokens.js';

const ATTRIBUTES = { suite: ['title', 'range'], page: ['title', 'range'], text: ['title'], table: ['title', 'link'], chart: ['title', 'type'], input: ['name', 'title', 'default', 'values'] };
const CHARTS = ['line', 'area', 'column', 'bar', 'pie'];
// Déjà pris par les autres adresses de l'application.
const RESERVED = /^(p|d|q|r|alerts|page|earliest|latest)$/;

const plain = (name) => /^[a-z_]\w*$/i.test(name) && !RESERVED.test(name);

/** Valeur par défaut d'un champ qui ne filtre pas. */
export const EVERY = '*';

/**
 * Lit une Suite. `names` d'une page : les paramètres qu'elle attend ; `inputs` : ses champs ;
 * `defaults` : la valeur d'un champ que l'adresse ne donne pas. `uses` d'un bloc : ses paramètres.
 */
export function parse(source) {
  const suite = { title: '', range: '-24h', pages: [] };
  const sections = [{ type: 'suite', line: 1, body: [] }];
  source.split(/\r?\n/).forEach((text, i) => {
    const line = i + 1;
    const start = text.match(/^===(?:\s+(.*))?$/);
    if (start) {
      const [, name, rest] = (start[1] ?? '').match(/^([\w-]*)(.*)$/);
      if (!name || !/^(\s|$)/.test(rest)) fail(line, tr('a page needs a plain name: === host'));
      if (sections.some((s) => s.type === 'page' && s.name === name)) fail(line, tr('the page “{name}” is written twice.', { name }));
      return void sections.push({ type: 'page', name, line, body: [], given: attributes('page', rest, line) });
    }
    const head = text.match(/^---(?:\s+(.*))?$/);
    if (!head) return void sections.at(-1).body.push(text);
    const [, type = '', rest] = (head[1] ?? '').match(/^(\w*)(.*)$/);
    if (!['text', 'table', 'chart', 'input'].includes(type)) fail(line, tr('unknown component “{name}”. Use table, chart, text or input.', { name: type }));
    if (sections.at(-1).type === 'suite') fail(line, tr('start a page first: === name'));
    sections.push({ type, line, body: [], given: attributes(type, rest, line) });
  });

  let names;
  let uses;
  let page;
  const links = [];
  const link = (target, line) => { checkLink(target, line); links.push([target, line]); };

  // Paramètres d'un texte ; `$row.…$` n'a de sens que dans le lien d'un tableau.
  const use = (text, line, row = false) => [...(text ?? '').matchAll(TOKEN)].filter((m) => m[1]).map((m) => {
    if (row && m[1].startsWith('row.') && !m[2]) return m;
    if (m[2] || !plain(m[1])) fail(line, tr('“{token}” cannot be used here. A parameter is a plain name, always escaped, without a filter; write $$ for a dollar sign.', { token: m[0] }));
    names.add(m[1]);
    uses.add(m[1]);
    return m;
  });

  for (const { type, name, line, body, given } of sections) {
    uses = new Set();
    const text = body.join('\n').trim();
    if (type === 'suite') {
      Object.assign(suite, attributes('suite', text.replace(/\n/g, ' '), 1));
      checkRange(suite.range, 1);
      continue;
    }
    if (type === 'page') {
      if (text) fail(line, tr('start a block first: --- table'));
      names = new Set();
      page = { name, title: given.title ?? '', range: given.range ?? suite.range, blocks: [], inputs: [], defaults: new Map() };
      suite.pages.push(page);
      use(page.title, line);
      checkRange(page.range, line);
      page.names = names;
      continue;
    }
    // Une recherche et ses paramètres, chacun à une place où ses guillemets le protègent.
    const search = () => {
      for (const m of use(text, line)) if (!alone(text, m)) fail(line, tr('{token} must stand alone as a value, outside quotes and macros: host={token}', { token: m[0] }));
      return text;
    };
    if (type === 'input') {
      const input = { name: given.name ?? '', title: given.title, default: given.default, query: search(), uses: [...uses] };
      if (!plain(input.name)) fail(line, tr('an input needs a plain name: --- input name=host'));
      if (page.inputs.some((i) => i.name === input.name)) fail(line, tr('the input “{name}” is written twice.', { name: input.name }));
      if (uses.has(input.name)) fail(line, tr('the list of “{name}” cannot depend on its own value.', { name: input.name }));
      if (given.values) input.values = given.values.split(',').map((v) => v.trim()).filter(Boolean);
      if (input.values && text) fail(line, tr('an input takes its list from values or from a search, not both.'));
      if (input.default) page.defaults.set(input.name, input.default);
      page.inputs.push(input);
      continue;
    }
    const block = { type, title: given.title };
    use(block.title, line);
    if (type === 'text') {
      use(text, line);
      block.nodes = markdown(text, (target) => link(target, line));
    } else {
      if (!text) fail(line, tr('the search is missing.'));
      block.query = search();
      block.uses = [...uses];
      if (type === 'chart') {
        block.chart = given.type ?? 'line';
        if (!CHARTS.includes(block.chart)) fail(line, tr('unknown chart type “{name}”.', { name: block.chart }));
      }
      if (given.link) {
        use(given.link, line, true);
        link(given.link, line);
        block.link = given.link;
      }
    }
    page.blocks.push(block);
  }
  if (!suite.pages.length) fail(1, tr('start a page first: === name'));
  for (const [target, line] of links) {
    const name = target.split('?')[0];
    if (!/^https?:/i.test(target) && !suite.pages.some((p) => p.name === name)) fail(line, tr('No page named “{name}”.', { name }));
  }
  for (const p of suite.pages) p.names = [...p.names].filter((n) => !p.defaults.has(n));
  return suite;
}

function fail(line, message) {
  throw new Error(tr('Line {line}: {message}', { line, message }));
}

function attributes(component, text, line) {
  const out = {};
  const rest = text.replace(/(\w+)=(?:"([^"]*)"|([^\s"]+))/g, (_, name, quoted, bare) => {
    if (!ATTRIBUTES[component].includes(name)) fail(line, tr('unknown attribute “{name}”.', { name }));
    out[name] = quoted ?? bare;
    return '';
  }).trim();
  if (rest) fail(line, tr('cannot read “{text}”.', { text: rest }));
  return out;
}

// Un paramètre devient une chaîne entre guillemets : il doit être une valeur entière, hors chaîne,
// hors macro ou commentaire, et jamais à la place d'une commande.
const CLOSED = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|\\./gs;
function alone(query, { 0: token, index }) {
  const before = query.slice(0, index);
  return !/["'`]/.test(before.replace(CLOSED, ' ')) && /(^|[\s=(,<>])$/.test(before) && !/[|[]\s*$/.test(before) && /^([\s),|\]]|$)/.test(query.slice(index + token.length));
}

// Même entre guillemets, « * » et une plage d'adresses élargissent une recherche, et rien ne les échappe.
// urbex retire aussi les commentaires ``` écrits dans une chaîne.
const WIDE = /\*|```|(^|\s)([\d.]+|[\da-f:]*:[\da-f:.]*)\/\d+(\s|$)/i;

/** Pose les paramètres dans une recherche, entre guillemets et échappés. `defaults` : écrites par l'auteur, ces valeurs peuvent tout prendre. */
export function fillSearch(query, get, defaults) {
  const { text, missing } = substitute(query, (name) => {
    const value = get(name);
    if (WIDE.test(value ?? '') && value !== defaults?.get(name)) throw new Error(tr('Search not run: the value of “{name}” would match more than itself (*, address range or ```).', { name }));
    return value;
  }, { filter: 's' });
  if (missing.length) throw new Error(tr('Search not run, missing: {names}.', { names: missing.join(', ') }));
  return text;
}

// Une autre page, ou une adresse http(s) dont le serveur est écrit dans la page.
function checkLink(target, line) {
  if (!/^[\w-]+(\?(?!(.*&)?(p|page)=)[^#\s]*)?$/.test(target) && !/^https?:\/\/[\w.-]+(:\d+)?([/?#]\S*)?$/i.test(target)) fail(line, tr('“{target}” is neither a page nor an http address.', { target }));
}

const checkRange = (range, line) => MODIFIER.test(range) || fail(line, tr('“{value}” is not a period. Use -7d or @d, for example.', { value: range }));

// Écriture de Splunk ; une recherche en temps réel (« rt ») ne finirait pas.
const MODIFIER = /^(?!rt)[-+@\w.]{1,40}$/;

/** Période d'une page : celle de l'adresse, sinon la sienne. */
export function period(page, get) {
  const [earliest, latest] = [get('earliest'), get('latest')];
  const range = earliest || latest ? { earliest: earliest ?? '0', latest: latest ?? 'now' } : { earliest: page.range, latest: 'now' };
  const wrong = Object.values(range).find((v) => !MODIFIER.test(v));
  return wrong === undefined ? range : { ...range, error: tr('“{value}” is not a period. Use -7d or @d, for example.', { value: wrong }) };
}

/**
 * Adresse d'un lien, valeurs encodées ; undefined s'il en manque une. Vers une page de la même
 * Suite, la période de l'adresse suit, sauf si le lien donne la sienne. Un champ resté sur « tous »
 * ne se transmet pas : la page visée prend sa propre valeur.
 */
export function linkTo(target, get) {
  if (!/^https?:/i.test(target) && target.includes('?')) {
    const [to, query] = target.split('?');
    const every = (pair) => { const name = pair.match(/=\$(\w+)\$$/)?.[1]; return name && get(name) === EVERY; };
    target = `${to}?${query.split('&').filter((pair) => !every(pair)).join('&')}`;
  }
  const { text, missing } = substitute(target, (name) => get(name) || undefined, { filter: 'u' });
  if (missing.length) return undefined;
  if (/^https?:/i.test(text)) return text;
  const [page, query = ''] = text.split('?');
  const next = [['p', get('p') ?? ''], ['page', page], ...(query ? new URLSearchParams(query.replace(/\+/g, '%2B')) : [])];
  if (!next.some(([k]) => k === 'earliest' || k === 'latest')) for (const k of ['earliest', 'latest']) if (get(k)) next.push([k, get(k)]);
  return `#${new URLSearchParams(next)}`;
}

/** Choix d'un champ : ses valeurs, ou la première colonne de sa recherche, que `label` peut nommer. */
export function choices(input, found) {
  const fields = found?.fields ?? [];
  const value = fields.find((f) => !f.startsWith('_') && (f !== 'label' || fields.length === 1));
  const label = fields.includes('label') ? 'label' : value;
  const rows = input.values ? input.values.map((v) => [v, v]) : (found?.rows ?? []).map((r) => [[r[value]].flat()[0], [r[label]].flat()[0]]);
  const list = new Map(input.default === EVERY ? [[EVERY, EVERY]] : []);
  for (const [v, name] of rows) if (v && !list.has(v)) list.set(v, name || v);
  return [...list].map(([v, name]) => ({ value: v, label: name }));
}

/** Adresse après un choix : les listes qui en dépendent repartent de leur valeur par défaut. */
export function choose(page, params, input, value) {
  const next = new URLSearchParams(params);
  const cleared = new Set();
  const clear = (name) => {
    if (cleared.has(name)) return;
    cleared.add(name);
    next.delete(name);
    for (const i of page.inputs) if (i.uses.includes(name)) clear(i.name);
  };
  clear(input.name);
  if (value && value !== input.default) next.set(input.name, value);
  return String(next);
}

/** Adresse d'une Suite, avec les paramètres d'un lien de tableau classique : `suite?page=host&name=…`. */
export const suiteHash = (app, name, params = []) => String(new URLSearchParams([['p', `${app}/${name}`], ...[...params].filter(([k]) => k !== 'p' && k !== 'd')]));

/** Markdown réduit : titres, listes, gras, code, liens. Rend des nœuds, jamais du HTML. */
function markdown(text, onlink) {
  const inline = (s) => {
    const out = [];
    let at = 0;
    for (const m of s.matchAll(/\*\*(.+?)\*\*|`(.+?)`|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      if (m[4]) onlink(m[4]);
      out.push({ text: s.slice(at, m.index) }, m[4] ? { tag: 'a', text: m[3], target: m[4] } : { tag: m[1] ? 'strong' : 'code', text: m[1] ?? m[2] });
      at = m.index + m[0].length;
    }
    return [...out, { text: s.slice(at) }];
  };
  return text.split(/\n\s*\n/).filter(Boolean).flatMap((part) => {
    const lines = part.split('\n');
    if (lines.every((l) => /^- /.test(l))) return { tag: 'ul', items: lines.map((l) => inline(l.slice(2))) };
    const title = lines[0].match(/^#+ (.*)/);
    const rest = lines.slice(title ? 1 : 0).join(' ');
    return [...(title ? [{ tag: 'h3', items: [inline(title[1])] }] : []), ...(rest ? [{ tag: 'p', items: [inline(rest)] }] : [])];
  });
}
