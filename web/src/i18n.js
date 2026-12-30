// Texts of the interface. The English written in the code serves as the key; each other language is a file in `lang/`.
// To add a language: copy `lang/fr.js`, translate it, and declare it in CATALOGS and LANGUAGES.
import fr from './lang/fr.js';

const CATALOGS = { en: {}, fr };
export const LANGUAGES = { en: 'English', fr: 'Français' };
const KEY = 'lang';

const wanted = globalThis.navigator?.languages ?? [];
const known = (l) => (Object.hasOwn(CATALOGS, l) ? l : undefined);
const short = (l) => l.slice(0, 2).toLowerCase();

/** The user's choice, otherwise the first known language of the browser, otherwise English. */
export const lang = known(globalThis.localStorage?.getItem(KEY)) ?? wanted.map(short).find(known) ?? 'en';
/** Regional variant of the browser for dates and numbers: `en-GB`, `fr-CH`… */
export const locale = wanted.find((l) => short(l) === lang) ?? lang;

const plurals = new Intl.PluralRules(locale);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(values, k) ? values[k] : m));

/** `tr('Remove “{name}”?', { name })` */
export const tr = (text, values = {}) => fill(CATALOGS[lang][text] ?? text, values);

/** `trn(n, '{n} panel', '{n} panels')`: the key is the plural, the translation gives one form per category. */
export function trn(n, one, other, values = {}) {
  const forms = CATALOGS[lang][other] ?? { one, other };
  return fill(forms[plurals.select(n)] ?? forms.other, { n, ...values });
}

/** The choice is read again on load: the address keeps the page and the inputs. */
export function setLanguage(next) {
  localStorage.setItem(KEY, next);
  location.reload();
}
