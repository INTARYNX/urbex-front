// Expressions `eval` que Splunk calcule dans le navigateur : <eval token="…">,
// <condition match="…"> et <colorPalette type="expression">.
import { fromWall, offset as zoneOffset, toWall } from '../zone.js';
import { tr } from '../i18n.js';

const WORDS = { and: 'AND', or: 'OR', not: 'NOT', xor: 'XOR', like: 'LIKE', in: 'IN', true: 'BOOL', false: 'BOOL', null: 'NAME' };
const LEXEME = /\s+|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|"((?:[^"\\]|\\.)*)"|'([^']*)'|\$([^$\s][^$]*)\$|([A-Za-z_][\w.:]*)|(<=|>=|!=|==|[-+*/%.=<>(),!])/gy;

function lex(source) {
  const out = [];
  LEXEME.lastIndex = 0;
  while (LEXEME.lastIndex < source.length) {
    const at = LEXEME.lastIndex;
    const m = LEXEME.exec(source);
    if (!m) throw new Error(tr('Unreadable expression: {text}', { text: source.slice(at, at + 30) }));
    const [, number, string, quoted, token, word, operator] = m;
    if (number !== undefined) out.push({ type: 'VALUE', value: Number(number) });
    // Une séquence inconnue reste telle quelle : elle sert aux expressions régulières.
    else if (string !== undefined) out.push({ type: 'VALUE', value: string.replace(/\\(["\\])/g, '$1') });
    else if (quoted !== undefined) out.push({ type: 'NAME', value: quoted, plain: true });
    else if (token !== undefined) out.push({ type: 'NAME', value: token.replace(/\|\w+$/, ''), plain: true });
    else if (word !== undefined) out.push({ type: WORDS[word.toLowerCase()] ?? 'NAME', value: word });
    else if (operator) out.push({ type: operator === '==' ? '=' : operator });
  }
  return out;
}

const absent = (v) => v === undefined || v === null;
const isNumber = (v) => !absent(v) && !Array.isArray(v) && typeof v !== 'boolean' && String(v).trim() !== '' && Number.isFinite(Number(v));
const text = (v) => (Array.isArray(v) ? v.join(' ') : typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v));
const list = (v) => (absent(v) ? [] : [v].flat());

function compare(a, b) {
  if (absent(a) || absent(b)) return null;
  if (isNumber(a) && isNumber(b)) return Math.sign(Number(a) - Number(b));
  const [x, y] = [text(a), text(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

function arithmetic(op, a, b) {
  if (absent(a) || absent(b)) return null;
  if (op === '+' && !(isNumber(a) && isNumber(b))) return isNumber(a) || isNumber(b) ? null : text(a) + text(b);
  if (!isNumber(a) || !isNumber(b)) return null;
  const [x, y] = [Number(a), Number(b)];
  const r = { '+': x + y, '-': x - y, '*': x * y, '/': x / y, '%': x % y }[op];
  return Number.isFinite(r) ? r : null;
}

const regex = (pattern, flags = '') => {
  const insensitive = /^\(\?i\)/.test(pattern);
  return new RegExp(pattern.replace(/^\(\?i\)/, '').replace(/\(\?P</g, '(?<'), flags + (insensitive ? 'i' : ''));
};

function like(value, pattern) {
  const source = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]');
  return new RegExp(`^${source}$`).test(value);
}

const pad = (n, width = 2) => String(n).padStart(width, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function strftime(seconds, format) {
  const d = toWall(seconds * 1000);
  const offset = zoneOffset(seconds * 1000) / 60000;
  const zone = `${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`;
  const part = {
    Y: () => d.getUTCFullYear(), m: () => pad(d.getUTCMonth() + 1), d: () => pad(d.getUTCDate()), e: () => String(d.getUTCDate()).padStart(2),
    H: () => pad(d.getUTCHours()), I: () => pad(d.getUTCHours() % 12 || 12), M: () => pad(d.getUTCMinutes()), S: () => pad(d.getUTCSeconds()),
    y: () => pad(d.getUTCFullYear() % 100), p: () => (d.getUTCHours() < 12 ? 'AM' : 'PM'), s: () => Math.floor(seconds), z: () => zone,
    A: () => DAYS[d.getUTCDay()], a: () => DAYS[d.getUTCDay()].slice(0, 3), B: () => MONTHS[d.getUTCMonth()], b: () => MONTHS[d.getUTCMonth()].slice(0, 3),
    w: () => d.getUTCDay(), F: () => strftime(seconds, '%Y-%m-%d'), T: () => strftime(seconds, '%H:%M:%S'), '%': () => '%',
  };
  return format.replace(/%(\d?)([NQ])/g, (_, n) => pad(d.getUTCMilliseconds(), 3).padEnd(Number(n || 3), '0').slice(0, Number(n || 3)))
    .replace(/%([A-Za-z%])/g, (all, c) => (part[c] ? part[c]() : all));
}

const FIXED = { s: 1e3, m: 60e3, h: 3600e3 };
const UNITS = { d: 'Date', mon: 'Month', y: 'FullYear' };
const unit = (u) => {
  if (/^(y|yr|yrs|year|years)$/.test(u)) return 'y';
  if (/^(q|qtr|qtrs|quarter|quarters)$/.test(u)) return 'q';
  if (/^mon/.test(u)) return 'mon';
  return u[0];
};

/** Date relative de Splunk : « -7d@d », « @w1 », « now », « +2h ». */
export function relativeTime(from, spec) {
  if (/^\d+(\.\d+)?$/.test(spec)) return Number(spec);
  let t = from * 1000;
  const parts = spec.replace(/^(rt|now)/, '').match(/[+-]\d*[a-z]+|@[a-z]+\d*/g) ?? [];
  for (const [i, part] of parts.entries()) {
    if (part[0] === '@') {
      const [, u, day] = part.match(/^@([a-z]+)(\d*)$/);
      const k = unit(u);
      if (FIXED[k]) {
        const shift = zoneOffset(t);
        t = Math.floor((t + shift) / FIXED[k]) * FIXED[k] - shift;
        continue;
      }
      const d = toWall(t);
      d.setUTCHours(0, 0, 0, 0);
      if (k === 'w') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - Number(day || 0) + 7) % 7));
      if (['mon', 'q', 'y'].includes(k)) d.setUTCDate(1);
      if (k === 'q') d.setUTCMonth(d.getUTCMonth() - (d.getUTCMonth() % 3));
      if (k === 'y') d.setUTCMonth(0);
      t = fromWall(d);
    } else {
      const [, sign, amount, u] = part.match(/^([+-])(\d*)([a-z]+)$/);
      let n = Number(amount || 1) * (sign === '-' ? -1 : 1);
      let k = unit(u);
      if (k === 'w') [n, k] = [n * 7, 'd'];
      if (k === 'q') [n, k] = [n * 3, 'mon'];
      // Une heure compte 60 minutes, même quand l'horloge change ; un jour garde l'heure murale.
      if (FIXED[k]) t += n * FIXED[k];
      else if (UNITS[k]) {
        const d = toWall(t);
        // Calé ensuite sur le mois, le 30 mars moins un mois est en février.
        if (k !== 'd' && /^@(mon|q|y)/.test(parts[i + 1] ?? '')) d.setUTCDate(1);
        d[`setUTC${UNITS[k]}`](d[`getUTC${UNITS[k]}`]() + n);
        t = fromWall(d);
      }
    }
  }
  return t / 1000;
}

function tostring(v, format) {
  if (absent(v)) return 'NULL';
  if (format === 'commas' && isNumber(v)) return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (format === 'hex' && isNumber(v)) return `0x${Math.trunc(v).toString(16).toUpperCase()}`;
  if (format === 'duration' && isNumber(v)) {
    const s = Math.trunc(v);
    const days = Math.floor(s / 86400);
    return `${days ? `${days}+` : ''}${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  }
  return text(v);
}

const numeric = (f) => (...a) => (a.every(isNumber) ? f(...a.map(Number)) : null);
const onText = (f) => (v, ...rest) => (absent(v) ? null : f(text(v), ...rest));
const round = (n, digits = 0) => Number(Math.round(Number(`${n}e${digits}`)) + `e${-digits}`);
const trim = (s, chars, left, right) => {
  const set = new Set(chars ?? ' \t\n\r');
  let [i, j] = [0, s.length];
  while (left && i < j && set.has(s[i])) i++;
  while (right && j > i && set.has(s[j - 1])) j--;
  return s.slice(i, j);
};
const best = (sign) => (...a) => a.flat().filter((v) => !absent(v)).reduce((x, y) => (compare(y, x) === sign ? y : x), null);
const at = (l, i) => l[i < 0 ? l.length + Number(i) : i];

const FUNCTIONS = {
  isnull: absent, isnotnull: (v) => !absent(v), null: () => null, true: () => true, false: () => false,
  isnum: isNumber, isint: (v) => isNumber(v) && Number.isInteger(Number(v)), isstr: (v) => !absent(v) && !isNumber(v) && typeof v !== 'boolean', isbool: (v) => typeof v === 'boolean',
  nullif: (a, b) => (compare(a, b) === 0 ? null : a), typeof: (v) => (absent(v) ? 'Invalid' : typeof v === 'boolean' ? 'Boolean' : isNumber(v) ? 'Number' : 'String'),
  len: onText((s) => [...s].length), lower: onText((s) => s.toLowerCase()), upper: onText((s) => s.toUpperCase()),
  substr: onText((s, start, n) => { const i = start > 0 ? start - 1 : Math.max(0, s.length + Number(start)); return s.substr(i, n); }),
  trim: onText((s, c) => trim(s, c, true, true)), ltrim: onText((s, c) => trim(s, c, true, false)), rtrim: onText((s, c) => trim(s, c, false, true)),
  replace: onText((s, p, r) => s.replace(regex(p, 'g'), String(r).replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1'))),
  match: onText((s, p) => regex(p).test(s)), like: onText((s, p) => like(s, p)), searchmatch: () => false,
  urldecode: onText((s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } }), urlencode: onText(encodeURIComponent),
  tonumber: (v, base) => { const n = base ? parseInt(v, base) : isNumber(v) ? Number(v) : NaN; return Number.isNaN(n) ? null : n; },
  tostring, round: numeric(round), abs: numeric(Math.abs), floor: numeric(Math.floor), ceiling: numeric(Math.ceil), ceil: numeric(Math.ceil),
  sqrt: numeric(Math.sqrt), exp: numeric(Math.exp), ln: numeric(Math.log), log: numeric((v, b = 10) => Math.log(v) / Math.log(b)), pow: numeric((a, b) => a ** b), pi: () => Math.PI, exact: (v) => v, random: () => Math.floor(Math.random() * 2147483647),
  min: best(-1), max: best(1),
  now: () => Math.floor(Date.now() / 1000), time: () => Date.now() / 1000, relative_time: (t, s) => (isNumber(t) ? relativeTime(Number(t), String(s)) : null),
  strftime: (t, f) => (isNumber(t) ? strftime(Number(t), String(f)) : null),
  strptime: onText((s) => { const t = Date.parse(s.replace(' ', 'T')); return Number.isNaN(t) ? null : t / 1000; }),
  split: onText((s, d) => s.split(d)), mvcount: (v) => list(v).length || null, mvindex: (v, i, j) => { const l = list(v); return j === undefined ? at(l, i) : l.slice(i < 0 ? l.length + i : i, (j < 0 ? l.length + j : j) + 1); },
  mvjoin: (v, d) => (absent(v) ? null : list(v).join(d)), mvappend: (...a) => a.flat().filter((v) => !absent(v)), mvdedup: (v) => [...new Set(list(v))], mvsort: (v) => list(v).map(text).sort(),
  mvfind: (v, p) => { const i = list(v).findIndex((x) => regex(p).test(text(x))); return i < 0 ? null : i; },
  cidrmatch: (c, ip) => {
    const n = (s) => String(s).split('.').reduce((a, b) => a * 256 + Number(b), 0);
    const [net, bits] = String(c).split('/');
    const size = 2 ** (32 - Number(bits ?? 32));
    return Math.floor(n(net) / size) === Math.floor(n(ip) / size);
  },
};

/** Compile une expression ; la fonction rendue reçoit `get(nom)`. */
export function compile(source) {
  const tokens = lex(source);
  let i = 0;
  const peek = (type) => tokens[i]?.type === type;
  const accept = (...types) => (types.includes(tokens[i]?.type) ? tokens[i++] : null);
  const expect = (type) => accept(type) ?? fail();
  const fail = () => { throw new Error(tr('Unreadable expression: {text}', { text: source })); };
  const binary = (next, types, make) => () => {
    let left = next();
    for (let t; (t = accept(...types)); ) left = make(t.type, left, next());
    return left;
  };
  const truth = (v) => v === true;

  function args() {
    expect('(');
    const out = [];
    if (accept(')')) return out;
    do out.push(or()); while (accept(','));
    expect(')');
    return out;
  }
  function call(name) {
    const a = args();
    switch (name) {
      case 'if': return (g) => (truth(a[0](g)) ? a[1](g) : a[2]?.(g));
      case 'case': return (g) => { for (let k = 0; k + 1 < a.length; k += 2) if (truth(a[k](g))) return a[k + 1](g); return null; };
      case 'validate': return (g) => { for (let k = 0; k + 1 < a.length; k += 2) if (!truth(a[k](g))) return a[k + 1](g); return null; };
      case 'coalesce': return (g) => { for (const f of a) { const v = f(g); if (!absent(v)) return v; } return null; };
      case 'in': return (g) => { const v = a[0](g); return a.slice(1).some((f) => compare(v, f(g)) === 0); };
    }
    const f = FUNCTIONS[name];
    if (!f) throw new Error(tr('Unknown function “{name}” in: {text}', { name, text: source }));
    return (g) => f(...a.map((x) => x(g)));
  }
  function primary() {
    if (accept('(')) { const e = or(); expect(')'); return e; }
    if (accept('-')) { const e = primary(); return (g) => arithmetic('-', 0, e(g)); }
    if (accept('+')) return primary();
    if (accept('!')) { const e = primary(); return (g) => !truth(e(g)); }
    const t = tokens[i++] ?? fail();
    if (t.type === 'VALUE') return () => t.value;
    if (t.type === 'NAME' || t.type === 'BOOL' || t.type === 'LIKE' || t.type === 'IN') {
      if (!t.plain && peek('(')) return call(t.value.toLowerCase());
      if (t.type === 'BOOL') { const b = t.value.toLowerCase() === 'true'; return () => b; }
      if (t.type === 'NAME') return (g) => g(t.value);
    }
    return fail();
  }
  const product = binary(primary, ['*', '/', '%'], (op, a, b) => (g) => arithmetic(op, a(g), b(g)));
  const sum = binary(product, ['+', '-'], (op, a, b) => (g) => arithmetic(op, a(g), b(g)));
  const joined = binary(sum, ['.'], (_, a, b) => (g) => { const [x, y] = [a(g), b(g)]; return absent(x) || absent(y) ? null : text(x) + text(y); });
  function comparison() {
    const left = joined();
    if (accept('IN')) { const a = args(); return (g) => { const v = left(g); return a.some((f) => compare(v, f(g)) === 0); }; }
    if (accept('LIKE')) { const right = joined(); return (g) => FUNCTIONS.like(left(g), right(g)); }
    const t = accept('=', '!=', '<', '>', '<=', '>=');
    if (!t) return left;
    const right = joined();
    const test = { '=': (c) => c === 0, '!=': (c) => c !== 0, '<': (c) => c < 0, '>': (c) => c > 0, '<=': (c) => c <= 0, '>=': (c) => c >= 0 }[t.type];
    return (g) => { const c = compare(left(g), right(g)); return c === null ? null : test(c); };
  }
  function not() {
    if (accept('NOT')) { const e = not(); return (g) => { const v = e(g); return absent(v) ? null : !truth(v); }; }
    return comparison();
  }
  const and = binary(not, ['AND'], (_, a, b) => (g) => truth(a(g)) && truth(b(g)));
  const xor = binary(and, ['XOR'], (_, a, b) => (g) => truth(a(g)) !== truth(b(g)));
  function or() {
    return binary(xor, ['OR'], (_, a, b) => (g) => truth(a(g)) || truth(b(g)))();
  }

  const e = or();
  if (i < tokens.length) fail();
  return e;
}

/** Valeur d'une expression, sous la forme qu'un jeton garde. */
export function evaluate(source, get) {
  const v = compile(source)(get);
  return absent(v) ? 'null' : typeof v === 'boolean' ? String(v) : text(v);
}

/** Condition d'un <condition match="…">. */
export const matches = (source, get) => compile(source)(get) === true;

