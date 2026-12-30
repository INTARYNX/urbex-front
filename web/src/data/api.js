// Datasets: the data models of Splunk and urbex, through the same routes.
import { call, getResults, runSearch, Unauthorized } from '../splunk.js';
import { own } from './model.js';

const PATH = '/datamodel/model';
const space = (acl) => `/servicesNS/${acl.sharing === 'user' ? encodeURIComponent(acl.owner) : 'nobody'}/${encodeURIComponent(acl.app)}`;
const path = ({ name, acl }) => `${space(acl)}${PATH}/${encodeURIComponent(name)}`;

function read(e) {
  const acceleration = JSON.parse(e.content.acceleration || '{}');
  const model = own(JSON.parse(e.content.description));
  return { name: e.name, title: model.displayName || e.name, acl: e.acl, acceleration, model };
}

export const list = async () => ((await call(`/servicesNS/-/-${PATH}`, { params: { count: 0 } })).entry ?? []).map(read).sort((a, b) => a.title.localeCompare(b.title));
export const get = async (entry) => read((await call(path(entry))).entry[0]);

/** Creates a shared model in an application. */
export const create = async (app, model) => read((await call(`/servicesNS/nobody/${encodeURIComponent(app)}${PATH}`, { method: 'POST', params: { name: model.modelName, description: JSON.stringify(model) } })).entry[0]);

/** Applies `change` to the model as it is at this moment on the server, and saves it. */
export async function edit(entry, change) {
  const now = await get(entry);
  const result = change(now.model);
  await call(path(entry), { method: 'POST', params: { description: JSON.stringify(now.model) } });
  return { entry: await get(entry), result };
}
export const remove = (entry) => call(path(entry), { method: 'DELETE' });

/** Splunk replaces all the acceleration settings: the others are sent back as they are. */
export async function accelerate(entry, enabled, earliest_time) {
  const { acceleration } = await get(entry);
  await call(path(entry), { method: 'POST', params: { acceleration: JSON.stringify({ ...acceleration, enabled, earliest_time }) } });
  return get(entry);
}

/** Progress of the acceleration: `{ complete, size, error }`, or nothing if the account cannot read it. */
export async function progress({ name, acl }) {
  try {
    const { content: c } = (await call(`${space(acl)}/admin/summarization/${encodeURIComponent(`tstats:DM_${acl.app}_${name}`)}`)).entry[0];
    return { complete: Number(c['summary.complete']), size: Number(c['summary.size']), error: c['summary.last_error'] };
  } catch (e) {
    if (e instanceof Unauthorized) throw e;
    return null;
  }
}

/** Applications where this account can write. */
export async function places() {
  const { entry = [] } = await call('/servicesNS/nobody/system/apps/local', { params: { count: 0 } });
  const l = entry.filter((e) => e.acl?.can_write && e.content.visible && !e.content.disabled).map((e) => ({ name: e.name, label: e.content.label || e.name }));
  return l.length ? l : [{ name: 'search', label: 'search' }];
}

/** Results of a search, in the application of the model. */
export async function rows(query, range, app, signal, count = 1000) {
  const { sid } = await runSearch(query, range, { signal, app });
  return getResults(sid, count, signal, { app });
}
