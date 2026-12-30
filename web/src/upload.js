// Fichier versé depuis le navigateur. urbex seulement : la route de Splunk ne prend qu'un petit texte.
import { call, currentContext } from './splunk.js';

const PATH = '/services/receivers/simple';

/** Vrai si ce compte peut verser un fichier dans ce serveur. */
export async function canUpload() {
  const [{ capabilities = [] }, info] = await Promise.all([currentContext(), call('/services/server/info')]);
  return capabilities.includes('edit_tcp') && info.entry[0].content.product_type === 'urbex';
}

const KINDS = { csv: 'csv', tsv: 'tsv', tab: 'tsv', psv: 'psv', json: '_json', jsonl: '_json', ndjson: '_json' };

/** Le sourcetype que laisse deviner un nom de fichier : son format, sinon ce nom sans date ni numéro. */
export function guessSourcetype(name) {
  const [, stem = name, end = ''] = name.toLowerCase().match(/^(.+?)(?:\.([a-z]+))?(?:[.-]\d+)*$/) ?? [];
  if (KINDS[end]) return KINDS[end];
  if (/^access([._-]|$)/.test(stem)) return 'access_combined';
  return stem.replace(/[^a-z_]+/g, '_').replace(/^_+|_+$/g, '') || 'file';
}

export const sendFile = (file, { index, sourcetype }) =>
  call(PATH, { method: 'POST', params: { index, sourcetype, source: file.name }, file });

const quoted = (v) => `"${v.replace(/[\\"]/g, '\\$&')}"`;
/** Recherche de ce qui vient d'être versé. */
export const queryOf = (files, index) => {
  const names = files.map((f) => `source=${quoted(f.name)}`);
  return `index=${quoted(index)} ${names.length > 1 ? `(${names.join(' OR ')})` : names[0]}`;
};
