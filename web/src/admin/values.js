// Grandeurs des index, et champs d'un formulaire qui ont vraiment changé.
import { locale } from '../i18n.js';

/** Carte ouverte depuis le bas d’une longue liste : l’amener à l’écran. */
export const reveal = (node) => node.scrollIntoView({ block: 'nearest' });

const CONTENTS = ['views', 'extensions', 'scheduled_searches', 'lookups', 'inputs', 'indexes', 'roles', 'programs', 'configuration'];
/** Ce qu'une application apporte, sans les listes vides ; une longue liste est coupée. */
export const appContents = (app, max = 12) => CONTENTS.filter((k) => app[k]?.length).map((k) => [k, app[k].length > max ? [...app[k].slice(0, max), `… (${app[k].length})`] : app[k]]);

const DAY = 86400;
const UNITS = ['megabyte', 'gigabyte', 'terabyte'];

/** Taille donnée en mégaoctets, comme le fait Splunk. */
export function fmtSize(mb) {
  let i = 0;
  let n = Number(mb) || 0;
  for (; n >= 1024 && i < UNITS.length - 1; i++) n /= 1024;
  return new Intl.NumberFormat(locale, { style: 'unit', unit: UNITS[i], maximumFractionDigits: n < 1 ? 2 : n < 10 ? 1 : 0 }).format(n);
}

/** Taille d'un fichier, en octets : au moins un kilooctet, comme un explorateur. */
export const fmtBytes = (n) => (n < 1048576 ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 }).format(Math.ceil(n / 1024)) : fmtSize(n / 1048576));

export const toDays = (seconds) => +(seconds / DAY).toFixed(2);
export const toGb = (mb) => +(mb / 1024).toFixed(2);

const STATES = ['hot', 'warm', 'cold', 'thawed'];
const sum = (list, key) => list.reduce((n, b) => n + b[key], 0);
const span = (list) => ({ start: Math.min(...list.map((b) => b.start)), end: Math.max(...list.map((b) => b.end)) });

/** Lignes de `dbinspect` : buckets du plus récent au plus ancien, et total de chaque état présent. */
export function bucketsByState(rows) {
  const list = rows
    .map((r) => ({ key: [r.splunk_server, r.path || r.bucketId].join(' '), id: r.id, state: r.state, start: Number(r.startEpoch), end: Number(r.endEpoch), events: Number(r.eventCount) || 0, mb: Number(r.sizeOnDiskMB) || 0, path: r.path, server: r.splunk_server }))
    .sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state) || b.end - a.end);
  const states = STATES.map((state) => [state, list.filter((b) => b.state === state)])
    .filter(([, l]) => l.length)
    .map(([state, l]) => ({ state, count: l.length, events: sum(l, 'events'), mb: sum(l, 'mb'), ...span(l) }));
  return { list, states };
}

/** Limites à envoyer : celles que l'on a changées, un champ vide gardant la valeur en place. */
export function limits({ days, gb, home, cold }, old = {}) {
  const out = {};
  if (days && days !== toDays(old.frozenTimePeriodInSecs)) out.frozenTimePeriodInSecs = Math.max(1, Math.round(days * DAY));
  if (gb && gb !== toGb(old.maxTotalDataSizeMB)) out.maxTotalDataSizeMB = Math.max(1, Math.round(gb * 1024));
  // Tailles par emplacement : un champ vide ou nul veut dire « sans limite ».
  for (const [size, key] of [[home, 'homePath.maxDataSizeMB'], [cold, COLD]]) {
    if ((size || 0) !== toGb(old[key] || 0)) out[key] = size ? Math.max(1, Math.round(size * 1024)) : 0;
  }
  return out;
}

const COLD = 'coldPath.maxDataSizeMB';
/** Vrai si ces limites peuvent retirer des événements déjà gardés. */
export const tighter = (next, old) => next.frozenTimePeriodInSecs < old.frozenTimePeriodInSecs || next.maxTotalDataSizeMB < old.maxTotalDataSizeMB || (next[COLD] > 0 && !(old[COLD] > 0 && next[COLD] >= old[COLD]));

/** Valeur d'un champ d'entrée : `default` et `$decideOnStartup` veulent dire « rien de choisi ». */
const chosen = (v) => (['default', '$decideOnStartup'].includes(v) ? '' : v ?? '');

/** Champs d'un formulaire d'entrée, lus dans l'objet du serveur ; `fields` : nom du paramètre → clé lue. */
export const inputDraft = (fields, old) => Object.fromEntries(Object.entries(fields).map(([param, name]) => [param, chosen(old[name])]));

/** Recherche des événements qu'une entrée a apportés. */
export function inputSearch(kind, { name, source, index }) {
  // La source d'un script est son chemin réel, sans les arguments ; ses `/` dépendent du système.
  if (kind === 'script' && !chosen(source)) {
    const program = name.match(/^(.*?\.(?:py|sh|bat|cmd|ps1|pl|js|exe))(?:\s|$)/i)?.[1] ?? name;
    const tail = program.replace(/^\$SPLUNK_HOME|^\./, '').split(/[\\/]+/).filter(Boolean).join('*');
    return `index=${chosen(index) || 'main'} source="*${tail}"`;
  }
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
