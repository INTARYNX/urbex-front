// Clic par défaut, sans <drilldown> : la recherche des événements d'où vient la valeur cliquée.
import { term } from '../requete.js';

/** Découpe une recherche en commandes, hors guillemets, crochets et macros. */
export function commands(query) {
  const out = [];
  let [start, quoted, depth, macro] = [0, false, 0, false];
  for (let i = 0; i < query.length; i++) {
    const c = query[i];
    if (c === '\\') i++;
    else if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '`') macro = !macro;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === '|' && depth <= 0 && !macro) {
      out.push(query.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(query.slice(start).trim());
  return out.filter((c, i) => c || i === 0);
}

const bare = (s) => s.replace(/^["']|["']$/g, '');
const words = (s) => s.match(/(?:"(?:[^"\\]|\\.)*"|'[^']*'|\((?:[^()]|\([^()]*\))*\)|[^\s,])+/g) ?? [];
const nameOf = (command) => command.match(/^\w+/)?.[0].toLowerCase() ?? '';
const TRANSFORMING = ['stats', 'chart', 'timechart', 'top', 'rare', 'sistats', 'sichart', 'sitimechart', 'sitop', 'sirare'];

/** Champs de regroupement d'un agrégat : `rows` en colonnes, `split` en séries. */
export function groups(command) {
  const name = nameOf(command).replace(/^si/, '');
  const all = words(command).slice(1);
  const at = (word) => all.findIndex((w) => w.toLowerCase() === word);
  const fields = (list) => {
    const stop = list.findIndex((w) => /^where$/i.test(w));
    return (stop < 0 ? list : list.slice(0, stop)).filter((w) => !/^\w+=/.test(w)).map(bare);
  };
  const [by, over] = [at('by'), at('over')];
  const after = by < 0 ? [] : fields(all.slice(by + 1));
  if (name === 'timechart') return { rows: ['_time'], split: after[0] };
  if (name === 'chart') return over < 0 ? { rows: after.slice(0, 1), split: after[1] } : { rows: fields(all.slice(over + 1, by < over ? undefined : by)).slice(0, 1), split: by > over ? after[0] : undefined };
  if (name === 'stats') return { rows: after };
  return { rows: [...after, ...fields(by < 0 ? all : all.slice(0, by)).filter((w) => !/^\d+$/.test(w))] };
}

/** `rename a as b` : [[a, b]] */
function renames(command) {
  if (nameOf(command) !== 'rename') return [];
  const w = words(command.slice(6)).map(bare);
  return w.flatMap((x, i) => (/^(as|to|->)$/i.test(x) && i > 0 && w[i + 1] ? [[w[i - 1], w[i + 1]]] : []));
}

// Commandes qui peuvent donner une autre valeur à un champ.
function changes(command, field) {
  const name = nameOf(command);
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (['eval', 'rex', 'convert', 'makemv', 'mvcombine', 'nomv', 'spath', 'strcat', 'bin', 'bucket', 'fillnull', 'filldown', 'replace', 'lookup', 'iplocation'].includes(name)) {
    if (name === 'fillnull' || name === 'filldown') return true;
    return new RegExp(`(^|[^\\w.])${escaped}([^\\w.]|$)`).test(command);
  }
  return command.startsWith('`') || ['untable', 'xyseries', 'transpose', 'append', 'appendcols', 'join', 'inputlookup', 'foreach'].includes(name);
}

const condition = (field, value) => {
  if (value === 'NULL') return `NOT ${field}=*`;
  return term(/[^\w.:]/.test(field) ? `"${field}"` : field, value);
};

/**
 * `click` : { name, value, name2, value2, row, whole, trellis }. `whole` : clic sur la ligne entière.
 * Rend le texte de la recherche des événements.
 */
export function drill(query, { name, value, name2, value2, row = {}, whole = false, trellis }) {
  const list = commands(query);
  const last = list.findLastIndex((c) => TRANSFORMING.includes(nameOf(c)));
  const one = (v) => [v].flat()[0];
  let wanted = [];
  const want = (field, v) => v !== undefined && v !== '' && !field.startsWith('_') && !wanted.some((w) => w.field === field) && wanted.push({ field, value: String(one(v)) });

  if (last >= 0) {
    const { rows, split } = groups(list[last]);
    // Nom affiché d'un champ, après les `rename` qui suivent l'agrégat.
    const shown = (f) => list.slice(last + 1).reduce((n, c) => renames(c).find(([a]) => a === n)?.[1] ?? n, f);
    for (const f of rows) {
      const d = shown(f);
      if (whole ? d in row : d === name || d === name2) want(f, d in row ? row[d] : d === name ? value : value2);
      if (trellis?.name === d) want(f, trellis.value);
    }
    const series = trellis && trellis.name === '' ? trellis.value : name2;
    if (split && series !== undefined && series !== name && series !== 'OTHER') want(split, String(series).replace(/^[\w()*.]+: /, ''));
  } else if (name2 === '_raw') {
    // Un mot cliqué dans un événement s'ajoute tel quel.
    const word = /^[\w.:-]+$/.test(value2) && !/^(AND|OR|NOT)$/.test(value2) ? value2 : `"${String(value2).replace(/[\\"]/g, '\\$&')}"`;
    return list.length === 1 && list[0] ? `${list[0]} ${word}` : `${list.join(' | ')} | search ${word}`.trim();
  } else if (name2 !== undefined) want(name2, value2);

  // Remonte vers les événements tant que les champs voulus gardent leur sens.
  let end = last < 0 ? list.length : last;
  for (let i = end - 1; last >= 0 && i > 0; i--) {
    const command = list[i];
    if (TRANSFORMING.includes(nameOf(command))) {
      const { rows, split } = groups(command);
      if (!wanted.every((w) => rows.includes(w.field)) || split) break;
      end = i;
    } else {
      // Avant le premier agrégat, tout reste en place : le filtre se pose à la fin.
      if (!list.slice(0, i).some((c) => TRANSFORMING.includes(nameOf(c)))) break;
      if (wanted.some((w) => changes(command, w.field))) break;
      const back = renames(command);
      wanted = wanted.map((w) => ({ ...w, field: back.find(([, b]) => b === w.field)?.[0] ?? w.field }));
    }
  }
  const kept = list.slice(0, end);
  const filter = wanted.map((w) => condition(w.field, w.value)).join(' ');
  if (!filter) return kept.join(' | ').trim();
  if (kept.length === 1 && kept[0]) return `${kept[0]} ${filter}`;
  return `${kept.join(' | ')} | search ${filter}`.trim();
}
