// JavaScript of classic dashboards: it has all the rights of the account, so nothing runs without an administrator's consent.
import { readFresh } from '../../fresh.js';
import { call, currentContext } from '../../splunk.js';
import { staticFile } from '../style.js';

// Stored outside the applications: none can authorize itself.
const PATH = '/servicesNS/nobody/system/configs/conf-app';
const PREFIX = 'urbex:';
const KEY = 'dashboard_scripts';

/** Applications whose scripts are authorized on this server. */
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

/** Application of a published file, from its address. */
export const appOf = (url) => decodeURIComponent(url.split('/')[4] ?? '');

/** Text of an application script, `null` if it is missing. The address then stays up to date in the cache. */
export async function readScript(url) {
  const res = await readFresh(url).catch(() => null);
  if (!res?.ok || !/javascript/.test(res.headers.get('content-type') ?? '')) return null;
  // Splunk gives a dummy `dashboard.js` to applications that have none.
  const text = await res.text();
  return text.startsWith('/*--fallback--') ? null : text;
}

/** Scripts of a dashboard, in Splunk's order: that of the application, then those it cites. */
export async function findScripts(app, names) {
  const common = staticFile(app, 'dashboard.js');
  const files = names.map((name) => ({ name, url: staticFile(app, name) }));
  if (common && (await readScript(common)) !== null) files.unshift({ name: 'dashboard.js', url: common });
  return { files, apps: [...new Set(files.filter((f) => f.url).map((f) => appOf(f.url)))] };
}
