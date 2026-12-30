// "$name$" tokens of Simple XML dashboards. Rules observed on Splunk 10.9:
// "$$" is worth "$"; an absent token or an unknown filter stays written as it is.
export const TOKEN = /\$\$|\$([\w@:.-][^$|"\r\n]*?)(?:\|(\w+))?\$/g;

const html = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[c]);
const FILTERS = {
  n: (s) => s,
  s: (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`,
  h: html,
  u: encodeURIComponent,
};

/** Writes a value as a string of a search. */
export const quote = FILTERS.s;

/** Replaces the tokens. `get(name)` returns undefined if it is absent; `filter` may be a function. */
export function substitute(text, get, { filter = 'n' } = {}) {
  const missing = [];
  const out = String(text ?? '').replace(TOKEN, (all, name, asked) => {
    if (name === undefined) return '$';
    if (asked && !FILTERS[asked]) return all;
    const value = get(name);
    if (value === undefined || value === null) {
      missing.push(name);
      return all;
    }
    return !asked && typeof filter === 'function' ? filter(value) : FILTERS[asked ?? filter](String(value));
  });
  return { text: out, missing };
}

/** Names cited by `depends` or `rejects`: "$a$, $b$". */
export const names = (list) => (list ?? '').split(',').map((s) => s.trim().replace(/^\$|\$$/g, '')).filter(Boolean);
