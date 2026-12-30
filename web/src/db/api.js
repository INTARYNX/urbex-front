// External databases of urbex: DB Connect files, through Splunk's `configs/conf-*` routes.
import { call, currentContext } from '../splunk.js';

const APP = '/servicesNS/nobody/splunk_app_db_connect';
const path = (file, name) => `${APP}/configs/conf-${file}${name === undefined ? '' : `/${encodeURIComponent(name)}`}`;

const list = async (file) => {
  const { entry = [] } = await call(path(file), { params: { count: 0 } });
  return entry.map((e) => ({ name: e.name, writable: !!e.acl?.can_write, ...e.content }));
};

export async function readAll() {
  const [connections, identities, inputs, context] = await Promise.all([list('db_connections'), list('identities'), list('db_inputs'), currentContext()]);
  const creator = context.roles.some((r) => r === 'admin' || r === 'db_connect_admin');
  return { connections, identities, inputs, creator };
}

/** `name` empty: creates an object, its name is in `values`. */
export const save = (file, name, values) => call(path(file, name || undefined), { method: 'POST', params: values });
export const remove = (file, name) => call(path(file, name), { method: 'DELETE' });

const status = async (kind, name) => (await call(`${APP}/db_connect/dbxproxy/${kind}/${encodeURIComponent(name)}/status`)).entry[0].content;
/** Opens the connection; fails with the database's message. */
export const tryConnection = (name) => status('connections', name);
export const inputStatus = (name) => status('inputs', name);

/** Only urbex has this screen: DB Connect has its own. An account without rights on the databases does not see it. */
export async function available() {
  const { generator } = await call('/services/server/info');
  if (generator?.build !== 'urbex') return false;
  const { connections, creator } = await readAll();
  return creator || connections.length > 0;
}
