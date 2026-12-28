// Le texte d'une Suite pendant qu'on l'écrit : ses couleurs, et ce qui peut suivre le curseur.
// Il est souvent incomplet ou faux : rien ici n'échoue, contrairement à la lecture de page.js.
import { complete } from '../complete.js';
import { splitPipe } from '../requete.js';
import { ATTRIBUTES, CHARTS, EVERY, MODIFIER, WIDTHS } from './page.js';

const COMPONENTS = Object.keys(ATTRIBUTES).filter((c) => c !== 'suite' && c !== 'page');

/** Parties du texte : `from` début, `body` fin de l'en-tête, `to` fin. */
export function sections(source) {
  const all = [{ kind: 'suite', from: 0, body: 0 }];
  for (const m of source.matchAll(/^(===|---)(?=\s|$)(?:[ \t]+([\w-]*))?.*$/gm)) {
    all.at(-1).to = m.index;
    all.push({ kind: m[1] === '===' ? 'page' : m[2] ?? '', name: m[2] ?? '', from: m.index, body: m.index + m[0].length + 1 });
  }
  all.at(-1).to = source.length;
  return all;
}

const HEADER = /(\w+)(=)("[^"]*"?|[^\s"]*)/g;
const SEARCH = /(?<comment>```[\s\S]*?(?:```|$))|(?<string>"(?:[^"\\]|\\[\s\S])*"?)|(?<macro>`[^`]*`?)|(?<param>\$\$|\$[\w.]+\$)|(?<pipe>[|[])(?<gap>\s*)(?<command>[a-z]\w*)?|\b(?<word>and|or|not|by|as|in|over|where)\b|(?<field>[\w.]+)(?=\s*!?=)/gi;
const PARAM = /(?<param>\$\$|\$[\w.]+\$)/g;

/** Morceaux du texte, [genre, texte] ; mis bout à bout ils redonnent le texte. */
export function paint(source) {
  const out = [];
  const put = (kind, text) => text && out.push([kind, text]);
  const cut = (text, pattern, draw) => {
    let at = 0;
    for (const m of text.matchAll(pattern)) {
      put('', text.slice(at, m.index));
      draw(m);
      at = m.index + m[0].length;
    }
    put('', text.slice(at));
  };
  const named = (m) => { for (const [kind, text] of Object.entries(m.groups)) put(kind === 'gap' ? '' : kind, text); };
  const header = (text) => cut(text, HEADER, ([, name, equal, value]) => {
    put('attribute', name);
    put('', equal);
    if (!value.startsWith('"')) return put('string', value);
    let at = 0;
    for (const m of value.matchAll(PARAM)) {
      put('string', value.slice(at, m.index));
      put('param', m[0]);
      at = m.index + m[0].length;
    }
    put('string', value.slice(at));
  });
  for (const { kind, from, body, to } of sections(source)) {
    if (kind === 'suite') { header(source.slice(from, to)); continue; }
    const head = source.slice(from, Math.min(body, to));
    const start = head.match(/^(?:===|---)[ \t]*[\w-]*/)[0];
    put(kind === 'page' ? 'page' : COMPONENTS.includes(kind) ? 'component' : 'unknown', start);
    header(head.slice(start.length));
    cut(source.slice(body, to), kind === 'text' ? PARAM : SEARCH, named);
  }
  return out;
}

const unique = (list) => [...new Set(list)];

/** Colonnes qu'une recherche nomme : ce qui suit `by`, `as`, `table`, `fields`, `top`. */
export function columns(query) {
  const lists = [...query.matchAll(/\b(?:by|over|table|fields|top|rare)\s+([^|[\]]+)/gi)].flatMap((m) => m[1].split(/[\s,]+/));
  const names = [...query.matchAll(/\bas\s+"?([\w.]+)/gi)].map((m) => m[1]);
  return unique([...lists, ...names, ...(/\b(count|top|rare)\b(?!\s*\(?\w*\)?\s+as\b)/i.test(query) ? ['count'] : [])]).filter((n) => /^[a-z_][\w.]*$/i.test(n) && !/^(as|by|over|limit|count\(.*)$/i.test(n));
}

// Après ces commandes, les champs des événements n'existent plus.
const TRANSFORMS = /\|\s*(stats|chart|timechart|geostats|top|rare|table|xyseries|transpose)\b/i;
const searches = (kind) => !['suite', 'page', 'text', 'tab', 'include'].includes(kind);

/**
 * Recherche qui dit quels champs ont les événements visés au curseur, et sa période ; null s'il n'y a
 * rien à regarder. Le mot en cours d'écriture, les paramètres et les sous-recherches n'y filtrent pas.
 */
export function sampleOf(source, cursor) {
  const all = sections(source);
  const index = all.findLastIndex((s) => s.from <= cursor);
  const here = all[index];
  if (!searches(here.kind)) return null;
  let body = source.slice(here.body, here.to);
  if (cursor >= here.body) {
    const at = cursor - here.body;
    const start = at - body.slice(0, at).match(/(\bNOT\s+)?[^\s|()[\]]*$/i)[0].length;
    const end = at + body.slice(at).match(/^[^\s|()[\]]*/)[0].length;
    if (end > start) body = `${body.slice(0, start)}*${body.slice(end)}`;
  }
  let base = body.replace(/```[\s\S]*?(```|$)/g, ' ');
  for (let before; before !== base;) { before = base; base = base.replace(/\[[^[\]]*\]/g, '*'); }
  base = splitPipe(base)[0]
    .replace(/(\bNOT\s+)?[\w.]+\s+IN\s*\([^()]*\$\w+\$[^()]*\)/gi, '*')
    .replace(/(\bNOT\s+)?([\w.]+\s*(!=|[<>]=?|=)\s*)?\$\w+\$/gi, '*')
    .replace(/\$\$/g, () => '$').replace(/\s+/g, ' ')
    // Une étoile finale ne change rien, mais ferait une autre recherche.
    .replace(/(?<!\b(OR|AND|NOT))( \*)+ ?$/i, '').trimEnd();
  if (!base.replace(/\b(AND|OR|NOT)\b|[\s*()]/g, '') || base.split('"').length % 2 === 0) return null;
  const page = all.findLast((s, i) => i <= index && s.kind === 'page');
  const range = [page, all[0]].map((s) => s && source.slice(s.from, s.kind === 'page' ? s.body : s.to).match(/\brange="?([^\s"]+)/)?.[1]).find(Boolean);
  return { search: `search ${base} | head 500 | fieldsummary maxvals=10`, earliest: MODIFIER.test(range ?? '') ? range : '-24h' };
}

// Champs que Splunk ajoute à tout événement.
const OWN = /^(_.*|date_.*|punct|linecount|timestartpos|timeendpos|splunk_server(_group)?|eventtype|tag(::.*)?)$/;

/** Champs vus par cette recherche, les plus fréquents d'abord, avec leurs valeurs courantes. */
export function seenIn(rows) {
  const kept = rows.filter((r) => /^[a-z][\w.]*$/i.test(r.field) && !OWN.test(r.field) && Number(r.count) > 0).sort((a, b) => b.count - a.count);
  return Object.fromEntries(kept.map((r) => {
    let modes = [];
    try { modes = JSON.parse(r.values).filter((v) => String(v.value).length <= 80); } catch { /* sans valeurs */ }
    return [r.field, { modes }];
  }));
}

const RANGES = ['-15m', '-1h', '-24h', '-7d', '-30d', '@d'];
// Écriture d'un attribut : sans guillemets quand sa valeur se choisit dans une liste.
const BARE = { type: 'type=', range: 'range=', name: 'name=', multiple: 'multiple=yes ', width: 'width=', page: 'page=' };

/** Propositions au curseur : { start, items: [{ label, insert, back }] }, `back` : recul du curseur après l'ajout. `pages` : celles de la dernière version juste ; `asked` : demandé au clavier ; `seen` : les champs des données. */
export function suggest(source, cursor, known = {}, pages = [], asked = false, seen = {}) {
  const all = sections(source);
  const index = all.findLastIndex((s) => s.from <= cursor);
  const here = all[index];
  const line = source.slice(source.lastIndexOf('\n', cursor - 1) + 1, cursor);
  const offer = (typed, items) => {
    const kept = items.map((i) => (typeof i === 'string' ? { label: i, insert: i } : i)).filter((i) => i.label.toLowerCase().startsWith(typed.toLowerCase()) && i.insert !== typed).slice(0, 10);
    return kept.length ? { start: cursor - typed.length, items: kept } : null;
  };

  const component = line.match(/^--+[ \t]*(\w*)$/);
  if (component) {
    const found = offer(component[1], COMPONENTS.map((c) => ({ label: c, insert: `--- ${c} ` })));
    return found && { ...found, start: cursor - line.length };
  }

  const first = all.findLastIndex((s, i) => i <= index && s.kind === 'page');
  const next = all.findIndex((s, i) => i > first && s.kind === 'page');
  const page = first < 0 ? [] : all.slice(first, next < 0 ? undefined : next);
  const inputs = page.filter((s) => s.kind === 'input').map((s) => source.slice(s.from, s.body).match(/\bname="?(\w+)/)?.[1]).filter(Boolean);
  const fieldsOf = (s) => (source.slice(s.from, s.body).match(/\bfields="?([^"\n]*)/)?.[1] ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  const typedHere = here.kind === 'write' ? fieldsOf(here) : [];
  // Le bloc qu'un `field` décrit.
  const writer = here.kind === 'field' && all.slice(0, index).findLast((s) => s.kind !== 'field');
  const used = page.length ? [...source.slice(page[0].from, page.at(-1).to).matchAll(/\$([a-z_]\w*)\$/gi)].map((m) => m[1]) : [];
  // Ceux des pages incluses ne sont pas écrits ici.
  const read = pages.find((p) => p.name === page[0]?.name);
  const given = read ? [...read.inputs.map((i) => i.name), ...read.names] : [];
  const parameters = unique([...typedHere, ...inputs, ...used, ...given]).map((n) => `$${n}$`);
  // Un « $ » sans son pareil sur la ligne ouvre un paramètre.
  const opened = line.split('$').length % 2 === 0 && line.match(/\$[\w.]*$/)?.[0];

  const rowFields = () => {
    const query = source.slice(here.body, here.to);
    return unique([...columns(query), ...(TRANSFORMS.test(query) ? [] : Object.keys(seen))]);
  };

  if (here.kind === 'suite' || cursor < here.body) {
    const quoted = line.split('"').length % 2 === 0;
    const [, name, value] = line.match(quoted ? /(\w+)="([^"]*)$/ : /(\w+)=([^\s"]*)$/) ?? [];
    if (name === 'link') {
      const [target, query] = value.split('?');
      const names = (p) => unique([...p.names, ...p.inputs.map((i) => i.name)]);
      if (query === undefined) return offer(value, pages.map((p) => ({ label: p.name, insert: names(p).length ? `${p.name}?${names(p)[0]}=` : p.name })));
      const pair = query.slice(query.lastIndexOf('&') + 1);
      if (!pair.includes('=')) return offer(pair, (pages.find((p) => p.name === target) ? names(pages.find((p) => p.name === target)) : []).map((n) => ({ label: n, insert: `${n}=` })));
      const typed = pair.slice(pair.indexOf('=') + 1);
      return typed === '' || opened ? offer(typed, [...(here.kind === 'text' ? [] : rowFields().map((c) => `$row.${c}$`)), ...parameters]) : null;
    }
    if (name) {
      if (opened) return offer(opened, parameters);
      return offer(value, { type: CHARTS, name: writer?.kind === 'write' ? fieldsOf(writer) : [], multiple: ['yes'], default: [EVERY], range: RANGES, width: Object.keys(WIDTHS), page: pages.map((p) => p.name).filter((n) => n !== page[0]?.name) }[name] ?? []);
    }
    if (quoted || !(here.kind === 'suite' ? /(^|\s)\w*$/ : /^(===|---)[ \t]+[\w-]+[ \t](.*[ \t])?\w*$/).test(line)) return null;
    const typed = line.match(/\w*$/)[0];
    const written = [...source.slice(here.from, here.kind === 'suite' ? here.to : here.body).matchAll(/(\w+)=/g)].map((m) => m[1]);
    const left = (Object.hasOwn(ATTRIBUTES, here.kind) ? ATTRIBUTES[here.kind] : []).filter((a) => !written.includes(a));
    return offer(typed, left.map((a) => (BARE[a] ? { label: a, insert: BARE[a] } : { label: a, insert: `${a}=""`, back: 1 })));
  }

  if (opened) return offer(opened, parameters);
  if (!searches(here.kind)) return null;
  const bodies = all.filter((s) => searches(s.kind)).map((s) => source.slice(s.body, s.to));
  const fields = unique(bodies.flatMap((b) => [...columns(b), ...[...b.matchAll(/\b([a-z_][\w.]*)\s*!?=/gi)].map((m) => m[1])]));
  const before = source.slice(here.body, cursor);
  // Rien n'est encore transformé par la commande en cours d'écriture.
  const raw = !TRANSFORMS.test(before.slice(0, before.lastIndexOf('|') + 1));
  const summary = { ...Object.fromEntries(fields.map((f) => [f, {}])), ...(raw && seen) };
  const found = complete(source.slice(here.body, here.to), cursor - here.body, known, summary, asked);
  // Seul un bloc qui écrit accepte ces commandes.
  const items = found?.items.filter((i) => here.kind === 'write' || !['outputlookup', 'collect'].includes(i.label));
  return items?.length ? { ...found, items, start: found.start + here.body } : null;
}
