// Jetons « $nom$ » des tableaux Simple XML. Règles relevées sur Splunk 10.9 :
// « $$ » vaut « $ » ; un jeton absent ou un filtre inconnu reste écrit tel quel.
export const TOKEN = /\$\$|\$([\w@:.-][^$|"\r\n]*?)(?:\|(\w+))?\$/g;

const html = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[c]);
const FILTERS = {
  n: (s) => s,
  s: (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`,
  h: html,
  u: encodeURIComponent,
};

/** Écrit une valeur comme une chaîne d'une recherche. */
export const quote = FILTERS.s;

/** Remplace les jetons. `get(nom)` rend undefined s'il est absent ; `filter` peut être une fonction. */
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

/** Noms cités par `depends` ou `rejects` : « $a$, $b$ ». */
export const names = (list) => (list ?? '').split(',').map((s) => s.trim().replace(/^\$|\$$/g, '')).filter(Boolean);
