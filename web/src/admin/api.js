// Administration : index, comptes, rôles et état du serveur, par les routes communes à Splunk et à urbex.
import { tr } from '../i18n.js';
import { call, currentContext, getResults, runSearch, Unauthorized } from '../splunk.js';
import { SENDERS, senders } from './forwarders.js';
import { writes } from './lookups.js';

const USERS = '/services/authentication/users';
const ROLES = '/services/authorization/roles';

const list = async (path, params = {}) => (await call(path, { params: { count: 0, ...params } })).entry ?? [];
const item = (e) => ({ ...e.content, name: e.name, acl: e.acl });
const one = (path, name) => `${path}/${encodeURIComponent(name)}`;

/** Ce que le compte peut administrer. */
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

// Un index appartient à une application : celle où il est déclaré.
const indexPath = ({ name, acl }) => one(`/servicesNS/nobody/${encodeURIComponent(acl?.app || 'search')}/data/indexes`, name);
export const createIndex = (values) => send('/servicesNS/nobody/search/data/indexes', values);
export const editIndex = (index, values) => send(indexPath(index), values);
export const removeIndex = (index) => drop(indexPath(index));
/** Ferme les buckets hot : ils deviennent warm. */
export const rollIndex = (index) => send(`${indexPath(index)}/roll-hot-buckets`);
export async function buckets({ name }) {
  const { sid } = await runSearch(`| dbinspect index="${name}"`, { earliest: '0', latest: '' });
  return (await getResults(sid, 0)).rows;
}

/** Forwarders vus depuis un jour. */
export async function forwarders() {
  const { sid } = await runSearch(SENDERS, { earliest: '-24h', latest: 'now' });
  return senders((await getResults(sid, 0)).rows, Date.now() / 1000);
}

// Serveur de déploiement. Une application est rangée dans une classe par son propre objet.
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
/** Relit les dossiers des applications à distribuer. */
export const reloadDeployment = () => send(`${DEPLOYMENT}/config/_reload`);
/** Dépose une archive parmi elles ; propre à urbex. */
export const sendDeploymentApp = (file, update) => call(`${DEPLOYMENT}/upload`, { method: 'POST', params: update ? { update: 1 } : {}, file });

/** `name` vide : crée le compte ou le rôle, son nom est dans `values`. */
export const saveUser = (name, values) => send(name ? one(USERS, name) : USERS, values);
export const removeUser = (name) => drop(one(USERS, name));
export const saveRole = (name, values) => send(name ? one(ROLES, name) : ROLES, values);
export const removeRole = (name) => drop(one(ROLES, name));

// Annuaire LDAP. Splunk ne relit ses fichiers qu'à la demande ; urbex, à chaque changement.
const GROUPS = '/services/admin/LDAP-groups';
export const reloadSignIn = (server) => (server.urbex ? null : send('/services/authentication/providers/services/_reload'));
export const directoryGroups = async () => (await list(GROUPS)).map(item).map((g) => ({ ...g, roles: g.roles ?? [], users: g.users ?? [] }));
export async function saveGroup({ strategy, name }, names, server) {
  await send(one(GROUPS, `${strategy},${name}`), { roles: names.length ? names : '' });
  await reloadSignIn(server);
}

// Fournisseur d'identité SAML. Splunk et urbex lisent ses métadonnées de la même façon.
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
/** Réglages que donnent des métadonnées ; le serveur range lui-même le certificat. */
export async function readMetadata(xml) {
  const [{ content: c }] = (await send('/services/admin/SAML-idp-metadata', { name: 'idpMetadataPayload', idpMetadataPayload: xml })).entry;
  return { issuerId: c.issuerId, idpSSOUrl: c.protocol_endpoints.idpSSOUrl, idpCertPath: c.idpCertPath, signAuthnRequest: c.signAuthnRequest ? 1 : 0, ...(c.ssoBinding && { ssoBinding: c.ssoBinding }) };
}

// Entrées : une route par sorte (`monitor`, `tcp/raw`, `udp`, `script`, `http`). Dans un nom, Splunk attend des `/` codés deux fois.
const inputPath = (kind, app, name) => `/servicesNS/nobody/${encodeURIComponent(app || 'search')}/data/inputs/${kind}${name ? `/${encodeURIComponent(name).replaceAll('%2F', '%252F')}` : ''}`;
const COLLECTOR = '/servicesNS/nobody/splunk_httpinput/data/inputs/http';
export const inputs = async (kind) => (await list(`/servicesNS/-/-/data/inputs/${kind}`)).map(item);
/** Sans objet d'origine, crée l'entrée : son nom est dans `values`. */
export const saveInput = (kind, old, values) => send(old.name ? inputPath(kind, old.acl.app, old.name) : kind === 'http' ? COLLECTOR : inputPath(kind), values);
export const switchInput = (kind, { name, acl, disabled }) => send(`${inputPath(kind, acl.app, name)}/${disabled ? 'enable' : 'disable'}`, {});
export const removeInput = (kind, { name, acl }) => drop(inputPath(kind, acl.app, name));
/** Port de la collecte HTTP : `disabled`, `port`, `enableSSL`. */
export const collector = async () => item((await list(`${COLLECTOR}/http`))[0]);
export const saveCollector = (values) => send(`${COLLECTOR}/http`, values);

const APPS = '/servicesNS/nobody/system/apps/local';
const UPLOAD = '/services/apps/upload';
/** Applications, avec dans `links` ce que le serveur permet d'en faire. */
export const apps = async () => (await list(APPS)).map((e) => ({ ...item(e), links: e.links ?? {} })).sort((a, b) => (a.label || a.name).localeCompare(b.label || b.name));
/** Ce que contient une archive ; rien n'est installé. */
export const previewApp = async (file) => item((await call(UPLOAD, { method: 'POST', params: { preview: 1 }, file })).entry[0]);
export const installApp = (file, update) => call(UPLOAD, { method: 'POST', params: update ? { update: 1 } : {}, file });
export const switchApp = ({ name, disabled }) => send(`${one(APPS, name)}/${disabled ? 'enable' : 'disable'}`, {});
export const removeApp = ({ name }) => drop(one(APPS, name));

export async function server() {
  const [info] = (await list('/services/server/info')).map(item);
  // Un compte sans le droit de voir les disques voit le reste.
  const disks = await list('/services/server/status/partitions-space').catch((e) => {
    if (e instanceof Unauthorized) throw e;
    return [];
  });
  return { info, disks: disks.map((e) => ({ path: e.content.mount_point, total: Number(e.content.capacity), free: Number(e.content.available ?? e.content.free) })) };
}

// Fichiers .conf. Une stanza se change dans l'application qui la porte ; dans un nom, Splunk attend des `/` codés deux fois.
const confPath = (file, app, name) => `/servicesNS/nobody/${encodeURIComponent(app || 'search')}/configs/conf-${file}${name ? `/${encodeURIComponent(name).replaceAll('%2F', '%252F')}` : ''}`;
export const confFiles = async () => (await list('/services/properties')).map((e) => e.name).sort();
export const stanzas = async (file) => (await list(`/servicesNS/-/-/configs/conf-${file}`)).map((e) => ({ name: e.name, acl: e.acl, content: e.content ?? {} }));
export const createStanza = (file, app, name, values) => send(confPath(file, app), { name, ...values });
/** Splunk ne trouve pas dans `configs` une stanza dont le nom contient `%2F`, seulement dans `properties`. */
export const encoded = (name) => /%2f/i.test(name);
export const editStanza = (file, { name, acl }, values) => send(encoded(name) ? `/servicesNS/nobody/${encodeURIComponent(acl.app)}/properties/${file}/${encodeURIComponent(name)}` : confPath(file, acl.app, name), values);
export const removeStanza = (file, { name, acl }) => drop(confPath(file, acl.app, name));

// Tables de correspondance.
const FILES = '/data/lookup-table-files';
export const lookups = async () => (await list(`/servicesNS/-/-${FILES}`)).map(item).sort((a, b) => a.name.localeCompare(b.name));
export const removeLookup = ({ name, acl }) => drop(one(`/servicesNS/${acl.sharing === 'user' ? encodeURIComponent(acl.owner) : 'nobody'}/${encodeURIComponent(acl.app)}${FILES}`, name));
export async function readLookup({ name, acl }) {
  const { sid, job } = await runSearch(`| inputlookup "${name}"`, { earliest: '0', latest: '' }, { app: acl.app });
  const table = await getResults(sid, 0, undefined, { app: acl.app });
  // Splunk rend au plus 50 000 lignes par réponse.
  for (let more = table.rows; more.length && table.rows.length < job.resultCount; ) {
    ({ rows: more } = await getResults(sid, 0, undefined, { app: acl.app, offset: table.rows.length }));
    table.rows = table.rows.concat(more);
  }
  if (table.rows.length !== Number(job.resultCount)) throw new Error(tr('The server only returned {n} rows of {total}.', { n: table.rows.length, total: job.resultCount }));
  return table;
}
/** Écrit une table et vérifie le nombre de lignes écrites ; `onpart` suit l'avancement, de 0 à 1. */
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
    // La table provisoire peut manquer si le premier envoi a échoué.
    if (parts.length > 1) await removeLookup({ name: draft, acl: { app } }).catch(() => {});
  }
}

/** Produit et système, qui décident des réglages à montrer. */
export async function product() {
  const [info] = (await list('/services/server/info')).map(item);
  return { urbex: info.product_type === 'urbex', windows: /windows/i.test(info.os_name ?? ''), started: Number(info.startup_time) || 0 };
}
/** Ce que le serveur dit attendre d'un redémarrage ; vide : rien. */
export async function restartNotice() {
  const message = (await list('/services/messages')).find((e) => e.name === 'restart_required')?.content.message ?? '';
  // urbex nomme les réglages en attente après la phrase de Splunk.
  const [, settings] = message.match(/ changes to take effect: (.+)$/s) ?? [];
  return settings ? `${tr('The server must be restarted for changes to take effect.')} ${settings}` : message;
}
export const restart = () => send('/services/server/control/restart', {});
