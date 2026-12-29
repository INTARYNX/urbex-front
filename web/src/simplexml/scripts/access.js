// JavaScript des tableaux classiques : il a tous les droits du compte, alors rien ne tourne sans l'accord d'un administrateur.
import { readFresh } from '../../fresh.js';
import { call, currentContext } from '../../splunk.js';
import { staticFile } from '../style.js';

// Rangé hors des applications : aucune ne peut s'autoriser elle-même.
const PATH = '/servicesNS/nobody/system/configs/conf-app';
const PREFIX = 'urbex:';
const KEY = 'dashboard_scripts';

/** Applications dont les scripts sont autorisés sur ce serveur. */
export async function allowedApps() {
  const { entry = [] } = await call(PATH, { params: { count: 0 } });
  return entry.filter((e) => e.name.startsWith(PREFIX) && e.acl?.app === 'system' && /^(1|true)$/i.test(e.content?.[KEY])).map((e) => e.name.slice(PREFIX.length));
}
export async function allowApp(app) {
  const name = PREFIX + app;
  const { entry = [] } = await call(PATH, { params: { count: 0 } });
  const known = entry.some((e) => e.name === name && e.acl?.app === 'system');
  await call(known ? `${PATH}/${encodeURIComponent(name)}` : PATH, { method: 'POST', params: { ...(known ? {} : { name }), [KEY]: 1 } });
}
export const revokeApp = (app) => call(`${PATH}/${encodeURIComponent(PREFIX + app)}`, { method: 'DELETE' });

export const canAllow = async () => ((await currentContext()).capabilities ?? []).includes('admin_all_objects');

/** Application d'un fichier publié, d'après son adresse. */
export const appOf = (url) => decodeURIComponent(url.split('/')[4] ?? '');

/** Texte d'un script d'application, `null` s'il manque. L'adresse reste ensuite à jour dans le cache. */
export async function readScript(url) {
  const res = await readFresh(url).catch(() => null);
  if (!res?.ok || !/javascript/.test(res.headers.get('content-type') ?? '')) return null;
  // Splunk donne un `dashboard.js` factice aux applications qui n'en ont pas.
  const text = await res.text();
  return text.startsWith('/*--fallback--') ? null : text;
}

/** Scripts d'un tableau, dans l'ordre de Splunk : celui de l'application, puis ceux qu'il cite. */
export async function findScripts(app, names) {
  const common = staticFile(app, 'dashboard.js');
  const files = names.map((name) => ({ name, url: staticFile(app, name) }));
  if (common && (await readScript(common)) !== null) files.unshift({ name: 'dashboard.js', url: common });
  return { files, apps: [...new Set(files.filter((f) => f.url).map((f) => appOf(f.url)))] };
}
