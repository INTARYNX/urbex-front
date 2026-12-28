// Administration : index, comptes, rôles et état du serveur, par les routes communes à Splunk et à urbex.
import { call, currentContext, Unauthorized } from '../splunk.js';

const USERS = '/services/authentication/users';
const ROLES = '/services/authorization/roles';

const list = async (path, params = {}) => (await call(path, { params: { count: 0, ...params } })).entry ?? [];
const item = (e) => ({ ...e.content, name: e.name, acl: e.acl });
const one = (path, name) => `${path}/${encodeURIComponent(name)}`;

/** Ce que le compte peut administrer. */
export async function abilities() {
  const { username, capabilities = [] } = await currentContext();
  const can = (c) => capabilities.includes(c);
  return { username, indexes: can('indexes_edit'), users: can('edit_user'), roles: can('edit_roles') };
}

export const indexes = async () => (await list('/services/data/indexes', { datatype: 'all' })).map(item);
export const users = async () => (await list(USERS)).map(item);
export const roles = async () => (await list(ROLES)).map(item);
export const capabilities = async () => (await list('/services/authorization/capabilities'))[0]?.content.capabilities ?? [];

const send = (path, params) => call(path, { method: 'POST', params });
const drop = (path) => call(path, { method: 'DELETE' });

// Un index appartient à une application : celle où il est déclaré.
const indexPath = ({ name, acl }) => one(`/servicesNS/nobody/${encodeURIComponent(acl?.app || 'search')}/data/indexes`, name);
export const createIndex = (values) => send('/servicesNS/nobody/search/data/indexes', values);
export const editIndex = (index, values) => send(indexPath(index), values);
export const removeIndex = (index) => drop(indexPath(index));

/** `name` vide : crée le compte ou le rôle, son nom est dans `values`. */
export const saveUser = (name, values) => send(name ? one(USERS, name) : USERS, values);
export const removeUser = (name) => drop(one(USERS, name));
export const saveRole = (name, values) => send(name ? one(ROLES, name) : ROLES, values);
export const removeRole = (name) => drop(one(ROLES, name));

export async function server() {
  const [info] = (await list('/services/server/info')).map(item);
  // Un compte sans le droit de voir les disques voit le reste.
  const disks = await list('/services/server/status/partitions-space').catch((e) => {
    if (e instanceof Unauthorized) throw e;
    return [];
  });
  return { info, disks: disks.map((e) => ({ path: e.content.mount_point, total: Number(e.content.capacity), free: Number(e.content.available ?? e.content.free) })) };
}
