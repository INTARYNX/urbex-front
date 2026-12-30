// Formulaires des fichiers .conf : ce qu'ils montrent, et ce qu'ils envoient.

/** Secret que le serveur ne rend pas, ou rend chiffré : il se remplace, sans se lire. */
export const isSecret = (key) => /password|pass4symmkey|secret|token/i.test(key) && !/_minlength$|^use/i.test(key);

const YES = ['1', 'true', 't', 'yes', 'y', 'enabled'];
const NO = ['0', 'false', 'f', 'no', 'n', 'disabled'];
/** Valeur comparable : Splunk rend `1` ce qui s'écrit `true`. */
export function plain(value, bool) {
  const v = value == null ? '' : String(value);
  const low = v.trim().toLowerCase();
  if (bool && YES.includes(low)) return '1';
  if (bool && NO.includes(low)) return '0';
  return v;
}

const META = /^eai:|^disabled$/;
const familyOf = (families, key) => families.find((f) => key.startsWith(f.prefix) && key.length > f.prefix.length);

/** Brouillon d'une stanza : les champs connus, et une ligne pour chaque autre clé. */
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

/** Clés à envoyer : celles qui ont changé ; une clé retirée part vide, ce qui la rend à sa valeur par défaut. */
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

/** Tags d'une stanza `[champ=valeur]`, et les clés qui passent de l'un à l'autre. */
export const tagsOf = (content) => Object.keys(content).filter((k) => !META.test(k) && plain(content[k], true) === '1').sort();
export function tagChanges(content, text) {
  const next = [...new Set(text.split(/[,\s]+/).filter(Boolean))];
  const old = tagsOf(content);
  return Object.fromEntries([...next.filter((t) => !old.includes(t)).map((t) => [t, 'enabled']), ...old.filter((t) => !next.includes(t)).map((t) => [t, 'disabled'])]);
}

/** Une stanza dont le nom commence par `prefix` (`tcp-ssl:`…) se montre sans lui. */
export const shortName = ({ prefix = '' }, name) => (name.startsWith(prefix) ? name.slice(prefix.length) : name);

/** Vrai si la page montre cette stanza. */
export const listed = ({ prefix = '', match }, name, content = {}) => name.startsWith(prefix) && (!match || match(name, content));

/** Un champ ou une page se montre selon le produit, le système et les autres valeurs. */
export const shown = ({ only, when }, server, values = {}) => (!only || only === (server.urbex ? 'urbex' : 'splunk') || (only === 'windows' && server.windows)) && (!when || when(values));
