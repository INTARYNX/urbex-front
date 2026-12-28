// Une Suite est un texte : des pages « === », faites de blocs « --- », un composant et sa recherche.
//   title="Web" range=-7d
//   === host title="Host $name$"
//   --- table title="Codes" link="status?code=$row.status$"
//   index=web host=$name$ | stats count by status
import { tr } from '../i18n.js';
import { extensionOf } from '../extension/frame.js';
import { RISKY } from '../requete.js';
import { commands } from '../simplexml/drill.js';
import { quote, substitute, TOKEN } from '../simplexml/tokens.js';

export const ATTRIBUTES = {
  suite: ['title', 'range'], page: ['title', 'range'], tab: ['name', 'title'], include: ['page'], input: ['name', 'title', 'default', 'values', 'multiple'],
  write: ['title', 'fields', 'button', 'width'], field: ['name', 'title', 'default', 'values'], text: ['title', 'width'], table: ['title', 'link', 'width'], list: ['title', 'link', 'width'], chart: ['title', 'type', 'width'], single: ['title', 'link', 'unit', 'caption', 'levels', 'width'], map: ['title', 'link', 'width'],
  extension: ['name', 'title', 'link', 'options', 'sets', 'height', 'width'],
};
export const CHARTS = ['line', 'area', 'column', 'bar', 'pie'];
// Largeurs d'un bloc, en douzièmes de la page.
export const WIDTHS = { '1/2': 6, '1/3': 4, '2/3': 8, '1/4': 3, '3/4': 9 };
// Déjà pris par les autres adresses de l'application.
const RESERVED = /^(p|d|q|r|alerts|page|tab|earliest|latest)$/;

const plain = (name) => /^[a-z_]\w*$/i.test(name) && !RESERVED.test(name);

/** Valeur par défaut d'un champ qui ne filtre pas. */
export const EVERY = '*';

/**
 * Lit une Suite. `names` d'une page : les paramètres qu'elle attend ; `inputs` : ses champs ;
 * `defaults` : la valeur d'un champ que l'adresse ne donne pas ; `tabs` : ses onglets, sous les blocs
 * communs. `uses` d'un bloc : ses paramètres.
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
    if (!Object.hasOwn(ATTRIBUTES, type) || type === 'suite' || type === 'page') fail(line, tr('unknown component “{name}”. Use table, list, chart, single, map, extension, text, input, write, field, tab or include.', { name: type }));
    if (sections.at(-1).type === 'suite') fail(line, tr('start a page first: === name'));
    sections.push({ type, line, body: [], given: attributes(type, rest, line) });
  });

  let names;
  let uses;
  let page;
  let blocks;
  let places;
  // Champs propres au bloc lu : ils ne viennent pas de l'adresse.
  let own = [];
  // Bloc qui écrit, tant que ne le suivent que des descriptions de ses champs.
  let writer;
  const links = [];
  const link = (target, line) => { checkLink(target, line); links.push([target, line]); };

  // Paramètres d'un texte ; `$row.…$` n'a de sens que dans le lien d'un tableau.
  const use = (text, line, row = false) => [...(text ?? '').matchAll(TOKEN)].filter((m) => m[1]).map((m) => {
    if (row && m[1].startsWith('row.') && !m[2]) return m;
    if (m[2] || !plain(m[1])) fail(line, tr('“{token}” cannot be used here. A parameter is a plain name, always escaped, without a filter; write $$ for a dollar sign.', { token: m[0] }));
    if (!own.includes(m[1])) names.add(m[1]);
    uses.add(m[1]);
    return m;
  });

  for (const { type, name, line, body, given } of included(sections)) {
    uses = new Set();
    own = [];
    if (type !== 'field') writer = undefined;
    const text = body.join('\n').trim();
    if (type === 'suite') {
      Object.assign(suite, attributes('suite', text.replace(/\n/g, ' '), 1));
      checkRange(suite.range, 1);
      continue;
    }
    if (type === 'page') {
      if (text) fail(line, tr('start a block first: --- table'));
      names = new Set();
      page = { name, title: given.title ?? '', range: given.range ?? suite.range, blocks: [], tabs: [], inputs: [], defaults: new Map() };
      blocks = page.blocks;
      page.places = places = [];
      page.writes = [];
      page.sets = [];
      suite.pages.push(page);
      use(page.title, line);
      checkRange(page.range, line);
      page.names = names;
      continue;
    }
    // Une recherche et ses paramètres, chacun à une place où ses guillemets le protègent.
    const search = () => {
      for (const m of use(text, line)) {
        if (!alone(text, m)) fail(line, tr('{token} must stand alone as a value, outside quotes and macros: host={token}', { token: m[0] }));
        places.push({ name: m[1], token: m[0], line, listed: listed(text, m) });
      }
      return text;
    };
    if (type === 'tab') {
      if (!/^[\w-]+$/.test(given.name ?? '')) fail(line, tr('a tab needs a plain name: --- tab name=errors'));
      if (page.tabs.some((t) => t.name === given.name)) fail(line, tr('the tab “{name}” is written twice.', { name: given.name }));
      if (text) fail(line, tr('start a block first: --- table'));
      use(given.title, line);
      blocks = [];
      page.tabs.push({ name: given.name, title: given.title || given.name, blocks });
      continue;
    }
    if (type === 'input') {
      const input = { name: given.name ?? '', title: given.title, default: given.default, query: search(), uses: [...uses] };
      if (!plain(input.name)) fail(line, tr('an input needs a plain name: --- input name=host'));
      if (page.inputs.some((i) => i.name === input.name)) fail(line, tr('the input “{name}” is written twice.', { name: input.name }));
      if (uses.has(input.name)) fail(line, tr('the list of “{name}” cannot depend on its own value.', { name: input.name }));
      if (given.values) input.values = given.values.split(',').map((v) => v.trim()).filter(Boolean);
      if (input.values && text) fail(line, tr('an input takes its list from values or from a search, not both.'));
      if (given.multiple) {
        if (given.multiple !== 'yes') fail(line, tr('“{name}” is either yes or absent.', { name: 'multiple' }));
        if (!input.values && !text) fail(line, tr('an input with several choices needs a list: values or a search.'));
        input.multiple = true;
      }
      if (input.default) page.defaults.set(input.name, input.multiple ? input.default.split(',').map((v) => v.trim()).filter(Boolean) : input.default);
      page.inputs.push(input);
      continue;
    }
    if (type === 'field') {
      const field = writer?.fields.find((f) => f.name === given.name);
      if (!field) fail(line, tr('a field follows the block that writes it: --- write fields="status"'));
      if (field.described) fail(line, tr('the field “{name}” is written twice.', { name: field.name }));
      const values = given.values?.split(',').map((v) => v.trim()).filter(Boolean);
      if (values && text) fail(line, tr('an input takes its list from values or from a search, not both.'));
      const query = search();
      const other = writer.fields.find((f) => uses.has(f.name));
      if (other) fail(line, tr('the list of “{name}” cannot depend on a field of the same form.', { name: field.name }));
      if (given.default === EVERY || (values && given.default && !values.includes(given.default))) fail(line, tr('the default value of “{name}” is not in its list.', { name: field.name }));
      Object.assign(field, { title: given.title, default: given.default, values, query, uses: [...uses], described: true });
      writer.uses.push(...uses);
      continue;
    }
    const block = { type, title: given.title };
    use(block.title, line);
    if (given.width) {
      if (!Object.hasOwn(WIDTHS, given.width)) fail(line, tr('unknown width “{name}”. Use {list}.', { name: given.width, list: Object.keys(WIDTHS).join(', ') }));
      block.width = WIDTHS[given.width];
    }
    if (type === 'text') {
      use(text, line);
      block.nodes = markdown(text, (target) => link(target, line));
    } else {
      if (!text) fail(line, tr('the search is missing.'));
      if (type === 'write') {
        own = (given.fields ?? '').split(',').map((f) => f.trim()).filter(Boolean);
        const bad = own.find((f, i) => !plain(f) || own.indexOf(f) !== i);
        if (bad) fail(line, tr('fields takes plain names, each written once: fields="note,owner".'));
      }
      block.query = search();
      block.uses = [...uses];
      if (type === 'write') {
        const unused = own.find((f) => !uses.has(f));
        if (unused) fail(line, tr('the search does not use the field “{name}”. Write ${name}$ in it.', { name: unused }));
        Object.assign(block, { fields: own.map((name) => ({ name, uses: [] })), button: given.button, uses: block.uses.filter((n) => !own.includes(n)), ...destination(text, line) });
        page.writes.push({ line, fields: own });
        writer = block;
      }
      if (type === 'chart') {
        block.chart = given.type ?? 'line';
        if (!CHARTS.includes(block.chart)) fail(line, tr('unknown chart type “{name}”.', { name: block.chart }));
      }
      if (type === 'extension') {
        if (!extensionOf(given.name)) fail(line, tr('an extension is named after its app: --- extension name=app.name'));
        if (given.height && !/^\d{2,4}$/.test(given.height)) fail(line, tr('height is a number of pixels.'));
        block.options = (given.options ?? '').split(',').map((o) => o.trim()).filter(Boolean).map((o) => {
          const [, key, value] = o.match(/^([\w.-]+)=(.*)$/) ?? fail(line, tr('options are pairs: options="max=100,unit=ms".'));
          use(value, line);
          return [key, value];
        });
        block.uses = [...uses];
        Object.assign(block, { extension: given.name, height: Number(given.height) || undefined, sets: (given.sets ?? '').split(',').map((s) => s.trim()).filter(Boolean) });
        page.sets.push(...block.sets.map((name) => ({ name, line })));
      }
      if (type === 'single') Object.assign(block, { unit: given.unit, caption: given.caption, levels: levels(given.levels, line) });
      if (given.link) {
        use(given.link, line, true);
        link(given.link, line);
        block.link = given.link;
      }
    }
    blocks.push(block);
  }
  if (!suite.pages.length) fail(1, tr('start a page first: === name'));
  for (const [target, line] of links) {
    const name = target.split('?')[0];
    if (!/^https?:/i.test(target) && !suite.pages.some((p) => p.name === name)) fail(line, tr('No page named “{name}”.', { name }));
  }
  // Plusieurs valeurs ne tiennent que dans une liste. Vérifié à la fin : un champ peut suivre la recherche qu'il filtre.
  for (const p of suite.pages) {
    const several = p.inputs.filter((i) => i.multiple).map((i) => i.name);
    const wrong = p.places.find((u) => several.includes(u.name) && !u.listed);
    if (wrong) fail(wrong.line, tr('“{name}” takes several values. Write host IN ({token}).', { name: wrong.name, token: wrong.token }));
    for (const { line, fields } of p.writes) {
      const twice = fields.find((f) => p.inputs.some((i) => i.name === f));
      if (twice) fail(line, tr('the input “{name}” is written twice.', { name: twice }));
    }
    const unknown = p.sets.find((s) => !p.inputs.some((i) => i.name === s.name));
    if (unknown) fail(unknown.line, tr('“{name}” is not an input of this page.', { name: unknown.name }));
    delete p.sets;
    delete p.places;
    delete p.writes;
  }
  for (const p of suite.pages) p.names = [...p.names].filter((n) => !p.defaults.has(n));
  return suite;
}

// Une page aux longueurs démesurées bloquerait le navigateur.
const MOST = 500;

/** Remplace chaque « include » par les blocs de la page visée ; les paramètres et les champs suivent. */
function included(sections) {
  const pages = new Map();
  let own;
  for (const s of sections) {
    if (s.type === 'page') pages.set(s.name, (own = []));
    else own?.push(s);
  }
  // Une page déjà développée ne l'est pas une seconde fois.
  const done = new Map();
  const expand = (name, above) => done.get(name) ?? done.set(name, pages.get(name).flatMap((s) => {
    if (s.type !== 'include') return s;
    const target = s.given.page ?? '';
    if (!target) fail(s.line, tr('which page? --- include page=header'));
    if (s.body.join('').trim()) fail(s.line, tr('start a block first: --- table'));
    if (!pages.has(target)) fail(s.line, tr('No page named “{name}”.', { name: target }));
    if ([...above, name].includes(target)) fail(s.line, tr('the page “{name}” would include itself.', { name: target }));
    const inside = expand(target, [...above, name]);
    // Les blocs écrits après l'inclusion tomberaient dans le dernier de ces onglets.
    if (inside.some((i) => i.type === 'tab')) fail(s.line, tr('the page “{name}” has tabs, it cannot be included.', { name: target }));
    if (inside.length > MOST) fail(s.line, tr('this page has too many blocks.'));
    return inside;
  })).get(name);
  return sections.flatMap((s) => {
    if (s.type === 'suite') return s;
    if (s.type !== 'page') return [];
    const blocks = expand(s.name, []);
    if (blocks.length > MOST) fail(s.line, tr('this page has too many blocks.'));
    return [s, ...blocks];
  });
}

function fail(line, message) {
  throw Object.assign(new Error(tr('Line {line}: {message}', { line, message })), { line });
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

const listed = (query, { 0: token, index }) => /\bIN\s*\(([^()]*,)?\s*$/i.test(query.slice(0, index)) && /^\s*[,)]/.test(query.slice(index + token.length));

// La destination est écrite dans la page, jamais tirée d'un paramètre, et rien d'autre n'agit. Une
// macro ou un commentaire (`) cacherait une commande à la confirmation.
const TABLE = /^outputlookup\s+((?:\w+=\w+\s+)*)("?)([\w.-]+)\2((?:\s+\w+=\w+)*)$/i;
const INDEX = /^collect((?:\s+(?:index|source|sourcetype|host|marker|addtime)=(?:"[^"\\$]*"|[^\s"$]+))+)$/i;

/** Où écrit une recherche : { target, mode }, `mode` vaut add, replace ou index. */
function destination(query, line) {
  if (query.includes('`')) fail(line, tr('a search that writes takes no macro and no comment.'));
  const last = commands(query).at(-1);
  const [, before, , table, after] = last.match(TABLE) ?? [];
  // Les index internes (« _… ») restent au serveur.
  const given = [...(last.match(INDEX)?.[1] ?? '').matchAll(/(\w+)=(?:"([^"]*)"|(\S+))/g)].filter((m) => /^index$/i.test(m[1])).map((m) => m[2] ?? m[3]);
  const index = given.length === 1 && /^[a-z0-9][\w-]*$/i.test(given[0]) ? given[0] : undefined;
  if (!(table || index) || [...query.matchAll(new RegExp(RISKY, 'gi'))].length !== 1) fail(line, tr('end the search with a single outputlookup or collect, its destination written here: | outputlookup append=true notes.csv'));
  return index ? { target: index, mode: 'index' } : { target: table, mode: /\bappend=(t|true|1)\b/i.test(`${before}${after}`) ? 'add' : 'replace' };
}

/** Seuils d'une valeur unique : du vert au rouge, ou l'inverse s'ils décroissent. */
function levels(text, line) {
  if (!text) return undefined;
  const list = text.split(',').map((v) => (v.trim() ? Number(v) : NaN));
  const down = list.length > 1 && list[0] > list[1];
  if (list.length > 3 || list.some((n, i) => Number.isNaN(n) || (i && (down ? n >= list[i - 1] : n <= list[i - 1])))) fail(line, tr('levels takes one to three ordered numbers: levels="10,50".'));
  const [green, yellow, orange, red] = ['0x53a051', '0xf8be34', '0xf1813f', '0xdc4e41'];
  const colors = [[green, red], [green, yellow, red], [green, yellow, orange, red]][list.length - 1];
  return down ? { steps: list.toReversed(), colors: colors.toReversed(), down } : { steps: list, colors, down };
}

// Même entre guillemets, « * » et une plage d'adresses élargissent une recherche, et rien ne les échappe.
// urbex retire aussi les commentaires ``` écrits dans une chaîne.
const WIDE = /\*|```|(^|\s)([\d.]+|[\da-f:]*:[\da-f:.]*)\/\d+(\s|$)/i;

// Dans un `eval`, une chaîne n'est qu'une valeur : elle n'élargit rien.
const harmless = (query, name) => {
  const token = `$${name}$`;
  const [first, ...rest] = commands(query);
  return !first.includes(token) && rest.every((c) => !c.includes(token) || (/^eval\s/i.test(c) && !c.includes('[')));
};

/** Pose les paramètres dans une recherche, entre guillemets et échappés. `defaults` : écrites par l'auteur, ces valeurs peuvent tout prendre. */
export function fillSearch(query, get, defaults) {
  const { text, missing } = substitute(query, (name) => {
    const value = get(name);
    const given = [defaults?.get(name)].flat();
    if ([value ?? ''].flat().some((v) => WIDE.test(v) && !given.includes(v) && (v.includes('```') || !harmless(query, name)))) throw new Error(tr('Search not run: the value of “{name}” would match more than itself (*, address range or ```).', { name }));
    return value;
  }, { filter: (value) => [value].flat().map((v) => quote(String(v))).join(', ') });
  if (missing.length) throw new Error(tr('Search not run, missing: {names}.', { names: missing.join(', ') }));
  return text;
}

// Une autre page, ou une adresse http(s) dont le serveur est écrit dans la page.
function checkLink(target, line) {
  if (!/^[\w-]+(\?(?!(.*&)?(p|page)=)[^#\s]*)?$/.test(target) && !/^https?:\/\/[\w.-]+(:\d+)?([/?#]\S*)?$/i.test(target)) fail(line, tr('“{target}” is neither a page nor an http address.', { target }));
}

const checkRange = (range, line) => MODIFIER.test(range) || fail(line, tr('“{value}” is not a period. Use -7d or @d, for example.', { value: range }));

// Écriture de Splunk ; une recherche en temps réel (« rt ») ne finirait pas.
export const MODIFIER = /^(?!rt)[-+@\w.]{1,40}$/;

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
 * ne se transmet pas : la page visée prend sa propre valeur. Plusieurs valeurs se répètent.
 */
export function linkTo(target, get) {
  if (!/^https?:/i.test(target) && target.includes('?')) {
    const [to, query] = target.split('?');
    target = `${to}?${query.split('&').flatMap((pair) => {
      const [, key, name] = pair.match(/^([^=]*)=\$(\w+)\$$/) ?? [];
      const value = name && get(name);
      if ([value].flat().includes(EVERY)) return [];
      return Array.isArray(value) ? value.map((v) => `${key}=${encodeURIComponent(v)}`) : pair;
    }).join('&')}`;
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

/** Rôle des colonnes d'une liste : `title`, sinon la première, puis `description`, puis les autres. */
export function roles(fields) {
  const kept = fields.filter((f) => !f.startsWith('_') || f === '_time' || f === '_raw');
  const title = kept.includes('title') ? 'title' : kept.find((f) => f !== 'description') ?? kept[0];
  const description = title !== 'description' && kept.includes('description') ? 'description' : undefined;
  return { title, description, details: kept.filter((f) => f !== title && f !== description) };
}

/** Coche ou décoche une valeur ; « tous » et un choix précis s'excluent. */
export function toggle(chosen, value, checked) {
  if (!checked) return chosen.filter((v) => v !== value);
  return value === EVERY ? [EVERY] : [...chosen.filter((v) => v !== EVERY), value];
}

/** Valeur d'un paramètre : celle de l'adresse, sinon la valeur par défaut ; une liste pour un champ à plusieurs choix. */
export function reader(page, params) {
  const several = new Set(page.inputs.filter((i) => i.multiple).map((i) => i.name));
  return (name) => {
    if (!several.has(name)) return params.get(name) || page.defaults.get(name);
    const list = params.getAll(name).filter(Boolean);
    return list.length ? [...new Set(list)] : page.defaults.get(name);
  };
}

/**
 * Blocs d'une page, par ligne : ceux qui ont une largeur, tant qu'ils y tiennent, et les valeurs
 * uniques sans largeur qui se suivent.
 */
export const rows = (blocks) => blocks.reduce((out, b) => {
  const row = out.at(-1);
  const fits = row && (b.width ? row[0].width && row.reduce((sum, r) => sum + r.width, b.width) <= 12 : b.type === 'single' && row[0].type === 'single' && !row[0].width);
  if (fits) row.push(b);
  else out.push([b]);
  return out;
}, []);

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
  if (String(value) !== String(page.defaults.get(input.name) ?? '')) for (const v of [value].flat()) if (v) next.append(input.name, v);
  return String(next);
}

/** Page et onglet écrits à cet endroit du texte. */
export function placeAt(source, at) {
  // La ligne du curseur compte en entier.
  const end = source.indexOf('\n', at);
  const before = source.slice(0, end < 0 ? undefined : end);
  const start = [...before.matchAll(/^===[ \t]+([\w-]+)/gm)].at(-1);
  if (!start) return {};
  const tab = [...before.slice(start.index).matchAll(/^---[ \t]+tab\b.*?\bname="?([\w-]+)/gm)].at(-1);
  return { page: start[1], tab: tab?.[1] };
}

/** Début d'une page dans le texte. */
export const startOf = (source, name) => Math.max(0, source.search(new RegExp(`^===[ \\t]+${name}(?![\\w-])`, 'm')));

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
