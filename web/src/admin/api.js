// Administration: indexes, accounts, roles and state of the server, through the routes common to Splunk and urbex.
import { tr } from '../i18n.js';
import { call, currentContext, getResults, runSearch, Unauthorized } from '../splunk.js';
import { SENDERS, senders } from './forwarders.js';
import { writes } from './lookups.js';

const USERS = '/services/authentication/users';
const ROLES = '/services/authorization/roles';

const list = async (path, params = {}) => (await call(path, { params: { count: 0, ...params } })).entry ?? [];
const item = (e) => ({ ...e.content, name: e.name, acl: e.acl });
const one = (path, name) => `${path}/${encodeURIComponent(name)}`;

/** What the account may administer. */
export async function abilities() {
  const { username, capabilities = [] } = await currentContext();
  const can = (c) => capabilities.includes(c);
  const inputs = { monitor: can('edit_monitor'), 'tcp/raw': can('edit_tcp'), 'tcp/cooked': can('edit_splunktcp'), udp: can('edit_udp'), script: can('edit_scripted'), http: can('edit_token_http') };
  return { username, config: can('admin_all_objects'), deployment: can('list_deployment_server') ? { edit: can('edit_deployment_server') } : null, restart: can('restart_splunkd'), lookups: can('output_file') && can('upload_lookup_files'), indexes: can('indexes_edit'), apps: can('install_apps') || can('edit_local_apps'), users: can('edit_user'), roles: can('edit_roles'), inputs: Object.values(inputs).some(Boolean) ? inputs : null };
}

export const indexes = async () => (await list('/services/data/indexes', { datatype: 'all' })).map(item);
export const users = async () => (await list(USERS)).map(item);
export const roles = async () => (await list(ROLES)).map(item);
export const capabilities = async () => (await list('/services/authorization/capabilities'))[0]?.content.capabilities ?? [];

const send = (path, params) => call(path, { method: 'POST', params });
const drop = (path) => call(path, { method: 'DELETE' });

// An index belongs to an application: the one where it is declared.
const indexPath = ({ name, acl }) => one(`/servicesNS/nobody/${encodeURIComponent(acl?.app || 'search')}/data/indexes`, name);
export const createIndex = (values) => send('/servicesNS/nobody/search/data/indexes', values);
export const editIndex = (index, values) => send(indexPath(index), values);
export const removeIndex = (index) => drop(indexPath(index));
/** Closes the hot buckets: they become warm. */
export const rollIndex = (index) => send(`${indexPath(index)}/roll-hot-buckets`);
export async function buckets({ name }) {
  const { sid } = await runSearch(`| dbinspect index="${name}"`, { earliest: '0', latest: '' });
  return (await getResults(sid, 0)).rows;
}

/** Forwarders seen for a day. */
export async function forwarders() {
  const { sid } = await runSearch(SENDERS, { earliest: '-24h', latest: 'now' });
  return senders((await getResults(sid, 0)).rows, Date.now() / 1000);
}

// Deployment server. An application is put in a class through its own object.
const DEPLOYMENT = '/services/deployment/server';
export async function deployment() {
  const [clients, classes, apps] = await Promise.all(['clients', 'serverclasses', 'applications'].map(async (l) => (await list(`${DEPLOYMENT}/${l}`)).map(item)));
  return { clients, classes, apps: apps.map((a) => ({ ...a, serverclasses: [a.serverclasses ?? []].flat() })) };
}
export const saveClass = (name, values) => send(name ? one(`${DEPLOYMENT}/serverclasses`, name) : `${DEPLOYMENT}/serverclasses`, values);
export const removeClass = (name) => drop(one(`${DEPLOYMENT}/serverclasses`, name));
export const mapApp = ({ name, restart }, serverclass) => send(one(`${DEPLOYMENT}/applications`, name), { serverclass, ...(restart !== undefined && { restartSplunkd: restart ? 1 : 0 }) });
export const unmapApp = (name, serverclass) => send(one(`${DEPLOYMENT}/applications`, name), { serverclass, unmap: 1 });
export const forgetClient = (name) => drop(one(`${DEPLOYMENT}/clients`, name));
/** Rereads the folders of the applications to distribute. */
export const reloadDeployment = () => send(`${DEPLOYMENT}/config/_reload`);
/** Drops an archive among them; specific to urbex. */
export const sendDeploymentApp = (file, update) => call(`${DEPLOYMENT}/upload`, { method: 'POST', params: update ? { update: 1 } : {}, file });

/** `name` empty: creates the account or the role, its name is in `values`. */
export const saveUser = (name, values) => send(name ? one(USERS, name) : USERS, values);
export const removeUser = (name) => drop(one(USERS, name));
export const saveRole = (name, values) => send(name ? one(ROLES, name) : ROLES, values);
export const removeRole = (name) => drop(one(ROLES, name));

// LDAP directory. Splunk only rereads its files on request; urbex, at each change.
const GROUPS = '/services/admin/LDAP-groups';
export const reloadSignIn = (server) => (server.urbex ? null : send('/services/authentication/providers/services/_reload'));
export const directoryGroups = async () => (await list(GROUPS)).map(item).map((g) => ({ ...g, roles: g.roles ?? [], users: g.users ?? [] }));
export async function saveGroup({ strategy, name }, names, server) {
  await send(one(GROUPS, `${strategy},${name}`), { roles: names.length ? names : '' });
  await reloadSignIn(server);
}

// SAML identity provider. Splunk and urbex read its metadata the same way.
const SAML_GROUPS = '/services/admin/SAML-groups';
export const samlGroups = async () => (await list(SAML_GROUPS)).map(item).map((g) => ({ ...g, roles: g.roles ?? [] }));
export async function saveSamlGroup(old, name, names, server) {
  await send(old ? one(SAML_GROUPS, old) : SAML_GROUPS, { ...(!old && { name }), roles: names });
  await reloadSignIn(server);
}
export async function dropSamlGroup(name, server) {
  await drop(one(SAML_GROUPS, name));
  await reloadSignIn(server);
}
/** Settings that metadata give; the server stores the certificate itself. */
export async function readMetadata(xml) {
  const [{ content: c }] = (await send('/services/admin/SAML-idp-metadata', { name: 'idpMetadataPayload', idpMetadataPayload: xml })).entry;
  return { issuerId: c.issuerId, idpSSOUrl: c.protocol_endpoints.idpSSOUrl, idpCertPath: c.idpCertPath, signAuthnRequest: c.signAuthnRequest ? 1 : 0, ...(c.ssoBinding && { ssoBinding: c.ssoBinding }) };
}

// Inputs: one route per kind (`monitor`, `tcp/raw`, `udp`, `script`, `http`). In a name, Splunk expects `/` encoded twice.
const inputPath = (kind, app, name) => `/servicesNS/nobody/${encodeURIComponent(app || 'search')}/data/inputs/${kind}${name ? `/${encodeURIComponent(name).replaceAll('%2F', '%252F')}` : ''}`;
const COLLECTOR = '/servicesNS/nobody/splunk_httpinput/data/inputs/http';
export const inputs = async (kind) => (await list(`/servicesNS/-/-/data/inputs/${kind}`)).map(item);
/** Without an original object, creates the input: its name is in `values`. */
export const saveInput = (kind, old, values) => send(old.name ? inputPath(kind, old.acl.app, old.name) : kind === 'http' ? COLLECTOR : inputPath(kind), values);
export const switchInput = (kind, { name, acl, disabled }) => send(`${inputPath(kind, acl.app, name)}/${disabled ? 'enable' : 'disable'}`, {});
export const removeInput = (kind, { name, acl }) => drop(inputPath(kind, acl.app, name));
/** Port of the HTTP collector: `disabled`, `port`, `enableSSL`. */
export const collector = async () => item((await list(`${COLLECTOR}/http`))[0]);
export const saveCollector = (values) => send(`${COLLECTOR}/http`, values);

const APPS = '/servicesNS/nobody/system/apps/local';
const UPLOAD = '/services/apps/upload';
/** Applications, with in `links` what the server allows to do with them. */
export const apps = async () => (await list(APPS)).map((e) => ({ ...item(e), links: e.links ?? {} })).sort((a, b) => (a.label || a.name).localeCompare(b.label || b.name));
/** What an archive contains; nothing is installed. */
export const previewApp = async (file) => item((await call(UPLOAD, { method: 'POST', params: { preview: 1 }, file })).entry[0]);
export const installApp = (file, update) => call(UPLOAD, { method: 'POST', params: update ? { update: 1 } : {}, file });
export const switchApp = ({ name, disabled }) => send(`${one(APPS, name)}/${disabled ? 'enable' : 'disable'}`, {});
export const removeApp = ({ name }) => drop(one(APPS, name));

export async function server() {
  const [info] = (await list('/services/server/info')).map(item);
  // An account without the right to see the disks sees the rest.
  const disks = await list('/services/server/status/partitions-space').catch((e) => {
    if (e instanceof Unauthorized) throw e;
    return [];
  });
  return { info, disks: disks.map((e) => ({ path: e.content.mount_point, total: Number(e.content.capacity), free: Number(e.content.available ?? e.content.free) })) };
}

// .conf files. A stanza is changed in the application that carries it; in a name, Splunk expects `/` encoded twice.
const confPath = (file, app, name) => `/servicesNS/nobody/${encodeURIComponent(app || 'search')}/configs/conf-${file}${name ? `/${encodeURIComponent(name).replaceAll('%2F', '%252F')}` : ''}`;
export const confFiles = async () => (await list('/services/properties')).map((e) => e.name).sort();
export const stanzas = async (file) => (await list(`/servicesNS/-/-/configs/conf-${file}`)).map((e) => ({ name: e.name, acl: e.acl, content: e.content ?? {} }));
export const createStanza = (file, app, name, values) => send(confPath(file, app), { name, ...values });
/** Splunk does not find in `configs` a stanza whose name contains `%2F`, only in `properties`. */
export const encoded = (name) => /%2f/i.test(name);
export const editStanza = (file, { name, acl }, values) => send(encoded(name) ? `/servicesNS/nobody/${encodeURIComponent(acl.app)}/properties/${file}/${encodeURIComponent(name)}` : confPath(file, acl.app, name), values);
export const removeStanza = (file, { name, acl }) => drop(confPath(file, acl.app, name));

// Lookup tables.
const FILES = '/data/lookup-table-files';
export const lookups = async () => (await list(`/servicesNS/-/-${FILES}`)).map(item).sort((a, b) => a.name.localeCompare(b.name));
export const removeLookup = ({ name, acl }) => drop(one(`/servicesNS/${acl.sharing === 'user' ? encodeURIComponent(acl.owner) : 'nobody'}/${encodeURIComponent(acl.app)}${FILES}`, name));
export async function readLookup({ name, acl }) {
  const { sid, job } = await runSearch(`| inputlookup "${name}"`, { earliest: '0', latest: '' }, { app: acl.app });
  const table = await getResults(sid, 0, undefined, { app: acl.app });
  // Splunk returns at most 50,000 rows per response.
  for (let more = table.rows; more.length && table.rows.length < job.resultCount; ) {
    ({ rows: more } = await getResults(sid, 0, undefined, { app: acl.app, offset: table.rows.length }));
    table.rows = table.rows.concat(more);
  }
  if (table.rows.length !== Number(job.resultCount)) throw new Error(tr('The server only returned {n} rows of {total}.', { n: table.rows.length, total: job.resultCount }));
  return table;
}
/** Writes a table and checks the number of rows written; `onpart` follows the progress, from 0 to 1. */
export async function writeLookup(name, app, table, onpart) {
  const draft = `${name.replace(/\.csv$/i, '')}_upload_${Date.now()}.csv`;
  const parts = writes(name, table, draft);
  try {
    for (const [i, { query, count }] of parts.entries()) {
      const { sid, job } = await runSearch(query, { earliest: '0', latest: '' }, { app });
      const { rows } = await getResults(sid, 1, undefined, { app });
      if (Number(rows[0]?.count) !== count) throw new Error((job.messages ?? []).filter((m) => m.type !== 'INFO').map((m) => m.text).join(' ') || tr('The server did not write every row.'));
      onpart((i + 1) / parts.length);
    }
  } finally {
    // The temporary table may be missing if the first sending failed.
    if (parts.length > 1) await removeLookup({ name: draft, acl: { app } }).catch(() => {});
  }
}

/** Product and system, which decide the settings to show. */
export async function product() {
  const [info] = (await list('/services/server/info')).map(item);
  return { urbex: info.product_type === 'urbex', windows: /windows/i.test(info.os_name ?? ''), started: Number(info.startup_time) || 0 };
}
/** What the server says it is waiting for a restart for; empty: nothing. */
export async function restartNotice() {
  const message = (await list('/services/messages')).find((e) => e.name === 'restart_required')?.content.message ?? '';
  // urbex names the pending settings after Splunk's sentence.
  const [, settings] = message.match(/ changes to take effect: (.+)$/s) ?? [];
  return settings ? `${tr('The server must be restarted for changes to take effect.')} ${settings}` : message;
}
export const restart = () => send('/services/server/control/restart', {});
