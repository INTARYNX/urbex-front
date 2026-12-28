// Bases externes d'urbex : fichiers de DB Connect, par les routes `configs/conf-*` de Splunk.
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

/** `name` vide : crée un objet, son nom est dans `values`. */
export const save = (file, name, values) => call(path(file, name || undefined), { method: 'POST', params: values });
export const remove = (file, name) => call(path(file, name), { method: 'DELETE' });

const status = async (kind, name) => (await call(`${APP}/db_connect/dbxproxy/${kind}/${encodeURIComponent(name)}/status`)).entry[0].content;
/** Ouvre la connexion ; échoue avec le message de la base. */
export const tryConnection = (name) => status('connections', name);
export const inputStatus = (name) => status('inputs', name);

/** Seul urbex a cet écran : DB Connect a le sien. Un compte sans droit sur les bases ne le voit pas. */
export async function available() {
  const { generator } = await call('/services/server/info');
  if (generator?.build !== 'urbex') return false;
  const { connections, creator } = await readAll();
  return creator || connections.length > 0;
}
