// Forms of the .conf files: what they show, and what they send.

/** Secret the server does not return, or returns encrypted: it is replaced, without being read. */
export const isSecret = (key) => /password|pass4symmkey|secret|token/i.test(key) && !/_minlength$|^use/i.test(key);

const YES = ['1', 'true', 't', 'yes', 'y', 'enabled'];
const NO = ['0', 'false', 'f', 'no', 'n', 'disabled'];
/** Comparable value: Splunk returns `1` for what is written `true`. */
export function plain(value, bool) {
  const v = value == null ? '' : String(value);
  const low = v.trim().toLowerCase();
  if (bool && YES.includes(low)) return '1';
  if (bool && NO.includes(low)) return '0';
  return v;
}

const META = /^eai:|^disabled$/;
const familyOf = (families, key) => families.find((f) => key.startsWith(f.prefix) && key.length > f.prefix.length);

/** Draft of a stanza: the known fields, and one line for each other key. */
export function confDraft({ fields = [], families = [] }, content = {}) {
  const known = new Set(fields.map((f) => f.key));
  const values = Object.fromEntries(fields.map((f) => [f.key, isSecret(f.key) ? '' : plain(content[f.key], f.type === 'bool')]));
  const rest = Object.keys(content).filter((k) => !known.has(k) && !META.test(k)).sort();
  const row = (key) => {
    const family = familyOf(families, key);
    return { prefix: family?.prefix ?? '', name: key.slice(family?.prefix.length ?? 0), value: isSecret(key) ? '' : plain(content[key]), old: key };
  };
  return { values, rows: rest.map(row) };
}

/** Keys to send: those that changed; a removed key goes empty, which gives it back its default value. */
export function confChanges({ fields = [] }, content, { values, rows }) {
  const bools = new Set(fields.filter((f) => f.type === 'bool').map((f) => f.key));
  const next = { ...values };
  for (const r of rows) if (r.name.trim()) next[r.prefix + r.name.trim()] = r.value;
  const out = {};
  for (const [key, value] of Object.entries(next)) {
    const text = String(value ?? '').trim();
    if (isSecret(key) ? text : text !== plain(content[key], bools.has(key)).trim()) out[key] = text;
  }
  for (const key of Object.keys(content)) if (!META.test(key) && !(key in next) && plain(content[key]) !== '') out[key] = '';
  return out;
}

/** Tags of a `[field=value]` stanza, and the keys that go from one to the other. */
export const tagsOf = (content) => Object.keys(content).filter((k) => !META.test(k) && plain(content[k], true) === '1').sort();
export function tagChanges(content, text) {
  const next = [...new Set(text.split(/[,\s]+/).filter(Boolean))];
  const old = tagsOf(content);
  return Object.fromEntries([...next.filter((t) => !old.includes(t)).map((t) => [t, 'enabled']), ...old.filter((t) => !next.includes(t)).map((t) => [t, 'disabled'])]);
}

/** A stanza whose name starts with `prefix` (`tcp-ssl:`…) is shown without it. */
export const shortName = ({ prefix = '' }, name) => (name.startsWith(prefix) ? name.slice(prefix.length) : name);

/** True if the page shows this stanza. */
export const listed = ({ prefix = '', match }, name, content = {}) => name.startsWith(prefix) && (!match || match(name, content));

/** A field or a page is shown according to the product, the system and the other values. */
export const shown = ({ only, when }, server, values = {}) => (!only || only === (server.urbex ? 'urbex' : 'splunk') || (only === 'windows' && server.windows)) && (!when || when(values));
