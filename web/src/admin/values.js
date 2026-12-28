// Grandeurs des index, et champs d'un formulaire qui ont vraiment changé.
import { locale } from '../i18n.js';

const DAY = 86400;
const UNITS = ['megabyte', 'gigabyte', 'terabyte'];

/** Taille donnée en mégaoctets, comme le fait Splunk. */
export function fmtSize(mb) {
  let i = 0;
  let n = Number(mb) || 0;
  for (; n >= 1024 && i < UNITS.length - 1; i++) n /= 1024;
  return new Intl.NumberFormat(locale, { style: 'unit', unit: UNITS[i], maximumFractionDigits: n < 10 && i ? 1 : 0 }).format(n);
}

export const toDays = (seconds) => +(seconds / DAY).toFixed(2);
export const toGb = (mb) => +(mb / 1024).toFixed(2);

/** Limites à envoyer : celles que l'on a changées, un champ vide gardant la valeur en place. */
export function limits({ days, gb }, old = {}) {
  const out = {};
  if (days && days !== toDays(old.frozenTimePeriodInSecs)) out.frozenTimePeriodInSecs = Math.max(1, Math.round(days * DAY));
  if (gb && gb !== toGb(old.maxTotalDataSizeMB)) out.maxTotalDataSizeMB = Math.max(1, Math.round(gb * 1024));
  return out;
}

/** Vrai si ces limites peuvent retirer des événements déjà gardés. */
export const tighter = (next, old) => next.frozenTimePeriodInSecs < old.frozenTimePeriodInSecs || next.maxTotalDataSizeMB < old.maxTotalDataSizeMB;

/** Valeur d'un champ d'entrée : `default` et `$decideOnStartup` veulent dire « rien de choisi ». */
const chosen = (v) => (['default', '$decideOnStartup'].includes(v) ? '' : v ?? '');

/** Champs d'un formulaire d'entrée, lus dans l'objet du serveur ; `fields` : nom du paramètre → clé lue. */
export const inputDraft = (fields, old) => Object.fromEntries(Object.entries(fields).map(([param, name]) => [param, chosen(old[name])]));

/** Recherche des événements qu'une entrée a apportés. */
export function inputSearch(kind, { name, source, index }) {
  const from = chosen(source) || { monitor: name, http: `http:${name.replace(/^http:\/\//, '')}` }[kind] || `${kind.slice(0, 3)}:${name.split(':').pop()}`;
  const quote = (text) => `source="${text.replaceAll('...', '*').replaceAll('\\', '\\\\')}"`;
  // Un dossier surveillé donne à chaque événement le nom de son fichier ; `...` vaut pour toute suite de dossiers.
  const slash = name.includes('\\') ? '\\' : '/';
  const where = kind === 'monitor' && !chosen(source) ? `(${quote(from)} OR ${quote(`${from.replace(/[\\/]$/, '')}${slash}*`)})` : quote(from);
  return `index=${chosen(index) || 'main'} ${where}`;
}

const key = (v) => JSON.stringify(Array.isArray(v) ? [...v].sort() : v ?? '');

/** Champs différents de l'objet d'origine ; une liste vidée s'envoie vide. */
export function changed(next, old = {}) {
  const differs = ([k, v]) => key(v) !== key(old[k] ?? (Array.isArray(v) ? [] : ''));
  return Object.fromEntries(Object.entries(next).filter(differs).map(([k, v]) => [k, Array.isArray(v) && !v.length ? '' : v]));
}

/** Motifs d'index à proposer : les deux jokers, les index du serveur, et ceux que le rôle cite déjà. */
export const patterns = (names, used) => [...new Set(['*', '_*', ...[...names, ...used].sort()])];
