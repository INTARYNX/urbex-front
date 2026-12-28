// Essai des Suites : une page est un texte, une section par composant, une recherche par section.
//   title="Host $name$" range=-7d
//   --- table title="Codes" link="status?code=$row.status$"
//   index=web host=$name$ | stats count by status
import { tr } from '../i18n.js';
import { substitute, TOKEN } from '../simplexml/tokens.js';

const ATTRIBUTES = { page: ['title', 'range'], text: ['title'], table: ['title', 'link'], chart: ['title', 'type'] };
const CHARTS = ['line', 'area', 'column', 'bar', 'pie'];
// Déjà pris par les autres adresses de l'application.
const RESERVED = /^(p|d|q|r|alerts)$/;

/** Lit une page. `names` : les paramètres qu'elle attend. */
export function parse(source) {
  const names = new Set();
  const page = { title: '', range: '-24h', blocks: [] };
  const sections = [{ type: 'page', line: 1, body: [] }];
  source.split(/\r?\n/).forEach((text, i) => {
    const head = text.match(/^---(?:\s+(.*))?$/);
    if (!head) return void sections.at(-1).body.push(text);
    const [, type = '', rest] = (head[1] ?? '').match(/^(\w*)(.*)$/);
    if (type === 'page' || !Object.hasOwn(ATTRIBUTES, type)) fail(i + 1, tr('unknown component “{name}”. Use table, chart or text.', { name: type }));
    sections.push({ type, line: i + 1, body: [], given: attributes(type, rest, i + 1) });
  });

  // Paramètres d'un texte ; `$row.…$` n'a de sens que dans le lien d'un tableau.
  const use = (text, line, row = false) => [...(text ?? '').matchAll(TOKEN)].filter((m) => m[1]).map((m) => {
    if (row && m[1].startsWith('row.') && !m[2]) return m;
    if (m[2] || !/^[a-z_]\w*$/i.test(m[1]) || RESERVED.test(m[1])) fail(line, tr('“{token}” cannot be used here. A parameter is a plain name, always escaped, without a filter; write $$ for a dollar sign.', { token: m[0] }));
    names.add(m[1]);
    return m;
  });

  for (const { type, line, body, given } of sections) {
    const text = body.join('\n').trim();
    if (type === 'page') {
      Object.assign(page, attributes('page', text.replace(/\n/g, ' '), 1));
      use(page.title, 1);
      if (page.range.includes('$')) fail(1, tr('the period is fixed.'));
      continue;
    }
    const block = { type, title: given.title };
    use(block.title, line);
    if (type === 'text') {
      use(text, line);
      block.nodes = markdown(text, line);
    } else {
      if (!text) fail(line, tr('the search is missing.'));
      for (const m of use(text, line)) if (!alone(text, m)) fail(line, tr('{token} must stand alone as a value, outside quotes and macros: host={token}', { token: m[0] }));
      if (type === 'chart') {
        block.chart = given.type ?? 'line';
        if (!CHARTS.includes(block.chart)) fail(line, tr('unknown chart type “{name}”.', { name: block.chart }));
      }
      if (given.link) {
        use(given.link, line, true);
        checkLink(given.link, line);
        block.link = given.link;
      }
      block.query = text;
    }
    page.blocks.push(block);
  }
  return { ...page, names: [...names] };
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

/** Pose les paramètres dans une recherche, entre guillemets et échappés. */
export function fillSearch(query, get) {
  const { text, missing } = substitute(query, (name) => {
    const value = get(name);
    if (WIDE.test(value ?? '')) throw new Error(tr('Search not run: the value of “{name}” would match more than itself (*, address range or ```).', { name }));
    return value;
  }, { filter: 's' });
  if (missing.length) throw new Error(tr('Search not run, missing: {names}.', { names: missing.join(', ') }));
  return text;
}

// Une autre page, ou une adresse http(s) dont le serveur est écrit dans la page.
function checkLink(target, line) {
  if (!/^[\w-]+(\?[^#\s]*)?$/.test(target) && !/^https?:\/\/[\w.-]+(:\d+)?([/?#]\S*)?$/i.test(target)) fail(line, tr('“{target}” is neither a page nor an http address.', { target }));
}

/** Adresse d'un lien, valeurs encodées ; undefined s'il en manque une. */
export function linkTo(target, get) {
  const { text, missing } = substitute(target, (name) => get(name) || undefined, { filter: 'u' });
  if (missing.length) return undefined;
  return /^https?:/i.test(text) ? text : `#p=${text.replace('?', '&')}`;
}

/** Adresse d'une page ouverte par le lien d'un tableau classique, `page?nom=valeur`. */
export const pageHash = (name, params) => String(new URLSearchParams([['p', name], ...[...params].filter(([k]) => !RESERVED.test(k))]));

/** Markdown réduit : titres, listes, gras, code, liens. Rend des nœuds, jamais du HTML. */
function markdown(text, line) {
  const inline = (s) => {
    const out = [];
    let at = 0;
    for (const m of s.matchAll(/\*\*(.+?)\*\*|`(.+?)`|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      if (m[4]) checkLink(m[4], line);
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
