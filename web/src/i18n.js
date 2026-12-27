// Textes de l'interface. L'anglais écrit dans le code sert de clé ; chaque autre langue est un fichier de `lang/`.
// Ajouter une langue : copier `lang/fr.js`, le traduire, et le déclarer dans CATALOGS et LANGUAGES.
import fr from './lang/fr.js';

const CATALOGS = { en: {}, fr };
export const LANGUAGES = { en: 'English', fr: 'Français' };
const KEY = 'lang';

const wanted = globalThis.navigator?.languages ?? [];
const known = (l) => (Object.hasOwn(CATALOGS, l) ? l : undefined);
const short = (l) => l.slice(0, 2).toLowerCase();

/** Choix de l'utilisateur, sinon première langue connue du navigateur, sinon l'anglais. */
export const lang = known(globalThis.localStorage?.getItem(KEY)) ?? wanted.map(short).find(known) ?? 'en';
/** Variante régionale du navigateur pour les dates et les nombres : `en-GB`, `fr-CH`… */
export const locale = wanted.find((l) => short(l) === lang) ?? lang;

const plurals = new Intl.PluralRules(locale);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(values, k) ? values[k] : m));

/** `tr('Remove “{name}”?', { name })` */
export const tr = (text, values = {}) => fill(CATALOGS[lang][text] ?? text, values);

/** `trn(n, '{n} panel', '{n} panels')` : la clé est le pluriel, la traduction donne une forme par catégorie. */
export function trn(n, one, other, values = {}) {
  const forms = CATALOGS[lang][other] ?? { one, other };
  return fill(forms[plurals.select(n)] ?? forms.other, { n, ...values });
}

/** Le choix se relit au chargement : l'adresse garde la page et les saisies. */
export function setLanguage(next) {
  localStorage.setItem(KEY, next);
  location.reload();
}
