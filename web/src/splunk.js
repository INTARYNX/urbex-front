// Minimal client of the Splunk REST API (search v2).
import { tr } from './i18n.js';
import { modulesOf } from './module.js';
import { setZone } from './zone.js';

const KEY = 'splunk.sessionKey';

export class Unauthorized extends Error {}

export const hasSession = () => !!sessionStorage.getItem(KEY);
export const logout = () => {
  user = '';
  setZone('');
  sessionStorage.removeItem(KEY);
};

/** `file`: a file, sent as it is as the body of the call. */
export async function call(path, { method = 'GET', params = {}, signal, file } = {}) {
  const data = new URLSearchParams({ output_mode: 'json' });
  for (const [k, v] of Object.entries(params)) for (const one of [v].flat()) data.append(k, one);
  const inUrl = method === 'GET' || method === 'DELETE' || !!file;
  const headers = {};
  const key = sessionStorage.getItem(KEY);
  if (file) headers['Content-Type'] = 'application/octet-stream';
  if (key) headers.Authorization = `Splunk ${key}`;
  const res = await fetch(inUrl ? `${path}?${data}` : path, { method, headers, body: file ?? (inUrl ? undefined : data), signal });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* non-JSON response */ }
  if (res.status === 401) {
    logout();
    throw new Unauthorized(tr('Wrong credentials or expired session.'));
  }
  if (!res.ok) throw new Error(json.messages?.map((m) => m.text).join(' ') || tr('Splunk returned error {status}', { status: res.status }));
  return json;
}

export async function login(username, password) {
  logout();
  const { sessionKey } = await call('/services/auth/login', { method: 'POST', params: { username, password } });
  sessionStorage.setItem(KEY, sessionKey);
  setZone((await currentContext()).tz);
}

// Login through an identity provider, on urbex. `state` does not leave this browser: without it, the return code is worth nothing.
const SAML = '/services/auth/saml';
const TRIP = 'saml.trip';
export const singleSignOn = () => fetch(SAML, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : {})).then((r) => r.enabled === true).catch(() => false);
export async function leaveForSignOn() {
  const { state, url, fields } = await call(SAML, { method: 'POST' });
  sessionStorage.setItem(TRIP, JSON.stringify({ state, hash: location.hash }));
  if (!Object.keys(fields).length) return location.assign(url);
  const form = Object.assign(document.createElement('form'), { method: 'post', action: url, hidden: true });
  for (const [name, value] of Object.entries(fields)) form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value }));
  document.body.append(form);
  form.submit();
}
/** Return from the provider: puts back the previous address and returns what is needed to finish; nothing if it is not one. */
export function returning() {
  const code = new URLSearchParams(location.hash.slice(1)).get('saml');
  if (!code) return null;
  const { state = '', hash = '' } = JSON.parse(sessionStorage.getItem(TRIP) ?? '{}');
  sessionStorage.removeItem(TRIP);
  history.replaceState(null, '', location.pathname + hash);
  return { code, state };
}
export async function finishSignOn({ code, state }) {
  if (code === 'refused') throw new Error(tr('The single sign-on was refused. An administrator can find the reason in the _audit index.'));
  logout();
  const { sessionKey } = await call(`${SAML}/session`, { method: 'POST', params: { code, state } });
  sessionStorage.setItem(KEY, sessionKey);
  setZone((await currentContext()).tz);
}

// Portable urbex opens the browser with a ticket, which is valid for one minute and once.
const PORTABLE = '/services/auth/portable';
export const portable = () => fetch(PORTABLE, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : {})).then((r) => r.enabled === true).catch(() => false);
/** The ticket of the address, which forgets it at once. */
export function takeTicket() {
  const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
  if (ticket) history.replaceState(null, '', location.pathname);
  return ticket;
}
export async function useTicket(ticket) {
  logout();
  const { sessionKey } = await call(PORTABLE, { method: 'POST', params: { ticket } });
  sessionStorage.setItem(KEY, sessionKey);
  setZone((await currentContext()).tz);
}

/** Changes the time zone of the account; empty: that of the server. */
export async function saveZone(tz) {
  await call(`/services/authentication/users/${encodeURIComponent(await currentUser())}`, { method: 'POST', params: { tz } });
  setZone(tz);
}

/** Application opened at login; `search`: the search. */
export const defaultApp = async () => (await currentContext()).defaultApp ?? '';
export const saveDefaultApp = async (app) => call(`/services/authentication/users/${encodeURIComponent(await currentUser())}`, { method: 'POST', params: { defaultApp: app } });

const JOBS_PATH = '/services/search/v2/jobs';
let user = '';

export const currentContext = async () => (await call('/services/authentication/current-context')).entry[0].content;

/** Account of the session, read once. */
export async function currentUser() {
  user ||= (await currentContext()).username;
  return user;
}

// The macros and objects of an application are only seen in its space.
const inApp = async (app, path) => (app ? `/servicesNS/${encodeURIComponent(await currentUser())}/${encodeURIComponent(app)}${path.slice(9)}` : path);

export const normalize = (query) => {
  const q = query.trim();
  return q.startsWith('|') || /^search\s/i.test(q) ? q : `search ${q}`;
};

/** Launches a search and waits for its end. Returns the sid and the state of the job. */
export async function runSearch(search, { earliest, latest }, { signal, onProgress, app, sampleRatio = 1 } = {}) {
  const JOBS = await inApp(app, JOBS_PATH);
  const params = { search, earliest_time: earliest, latest_time: latest, status_buckets: app ? 0 : 300, adhoc_search_level: 'smart' };
  if (sampleRatio > 1) params.sample_ratio = sampleRatio;
  // Without a signal: the sid is needed to be able to cancel the job on the Splunk side.
  const { sid } = await call(JOBS, { method: 'POST', params });
  try {
    for (let delay = 150; ; delay = Math.min(delay * 1.5, 1000)) {
      signal?.throwIfAborted();
      const { entry } = await call(`${JOBS}/${sid}`, { signal });
      const job = entry?.[0]?.content;
      if (job?.isFailed) throw new Error(job.messages?.map((m) => m.text).join(' ') || tr('The search failed.'));
      if (job?.isDone) return { sid, job };
      onProgress?.(job?.doneProgress ?? 0);
      await new Promise((r) => setTimeout(r, delay));
    }
  } catch (error) {
    if (signal?.aborted) call(`${JOBS}/${sid}`, { method: 'DELETE' }).catch(() => {});
    throw error;
  }
}

export const getEvents = (sid, offset, count, signal) =>
  call(`${JOBS_PATH}/${sid}/events`, { params: { offset, count }, signal }).then((r) => r.results ?? []);

/** `post`: sequence of commands applied to the results, without relaunching the search. */
export const getResults = async (sid, count, signal, { app, post, offset = 0 } = {}) =>
  call(`${await inApp(app, JOBS_PATH)}/${sid}/results`, { method: post ? 'POST' : 'GET', params: { count, ...(post && { search: post }), ...(offset && { offset }) }, signal }).then((r) => ({
    fields: (r.fields ?? []).map((f) => f.name ?? f),
    rows: r.results ?? [],
  }));

/** True if this server declares the index; a search head sometimes does not know those of its indexers. */
export const hasIndex = (name) => listIndexes().then((l) => l.includes(name));
export const listIndexes = () => call('/services/data/indexes', { params: { count: 0 } }).then((r) => r.entry.map((e) => e.name));

export const getFieldSummary = (sid, signal) =>
  call(`${JOBS_PATH}/${sid}/summary`, { params: { top_count: 10, min_freq: 0.05 }, signal }).then((r) => r.fields ?? {});

// Dashboards: Simple XML views of the user, in the "search" app.
async function userPath(resource) {
  return `/servicesNS/${encodeURIComponent(await currentUser())}/search/${resource}`;
}
const viewsPath = () => userPath('data/ui/views');

export async function createView(name, xml) {
  await call(await viewsPath(), { method: 'POST', params: { name, 'eai:data': xml } });
}

// A Suite is a view like any other: its text tells it apart.
/** Classic dashboards of all the visible applications. */
export const listAllViews = () => viewsWhere('eai:data!=*urbex-suite*');
export const listSuites = () => viewsWhere('eai:data=*urbex-suite*');

/** Applications with a menu: tab, pages and home of each. An account that cannot list the applications sees their folder name. */
export async function listModules() {
  const every = { count: 0 };
  const { entry: navs = [] } = await call('/servicesNS/-/-/data/ui/nav', { params: every });
  if (!navs.length) return [];
  const [apps, boards, suites] = await Promise.all([
    call('/services/apps/local', { params: every }).then((r) => r.entry, (e) => { if (e instanceof Unauthorized) throw e; return []; }),
    listAllViews(),
    listSuites(),
  ]);
  // Pages specific to Splunk Web and Dashboard Studio are not shown here.
  return modulesOf(navs, apps, [...boards.filter((v) => v.drawable), ...suites.map((s) => ({ ...s, suite: true }))]);
}

async function viewsWhere(content) {
  const params = { count: 0, search: `isDashboard=1 isVisible=1 ${content}`, f: ['label', 'isDashboard', 'isVisible', 'rootNode', 'version'] };
  const { entry = [] } = await call('/servicesNS/-/-/data/ui/views', { params });
  return entry.map((e) => ({ name: e.name, app: e.acl?.app ?? 'search', owner: e.acl?.owner, mine: e.acl?.sharing === 'user', writable: !!e.acl?.can_write && e.content.version !== '2', drawable: e.content.version !== '2' && e.content.rootNode !== 'view', title: e.content.label || e.name }));
}

// A shared view is modified in the "nobody" space of its application, a private one in that of its account.
const viewPath = ({ name, acl }) =>
  `/servicesNS/${encodeURIComponent(acl.sharing === 'user' ? acl.owner : 'nobody')}/${encodeURIComponent(acl.app)}/data/ui/views/${encodeURIComponent(name)}`;

/** A view: its name, its text and its rights. The following functions take it as it is. */
export async function getView(app, name) {
  const { entry: [e] } = await call(await inApp(app, `/services/data/ui/views/${encodeURIComponent(name)}`));
  return { name: e.name, xml: e.content['eai:data'], acl: e.acl };
}
export async function saveView(view, xml) {
  await call(viewPath(view), { method: 'POST', params: { 'eai:data': xml } });
  return { ...view, xml };
}
export const removeView = (view) => call(viewPath(view), { method: 'DELETE' });

/** `sharing`: user, app or global. Returns the view with its new rights. */
export async function shareView(view, sharing, { read, write }) {
  const perms = sharing === 'user' ? {} : { 'perms.read': read.join(','), 'perms.write': write.join(',') };
  const { entry: [e] } = await call(`${viewPath(view)}/acl`, { method: 'POST', params: { owner: view.acl.owner, sharing, ...perms } });
  return { ...view, acl: e.acl };
}

/** Roles of the server, or those of the account if it cannot list them. */
export async function listRoles() {
  try {
    return (await call('/services/authorization/roles', { params: { count: 0 } })).entry.map((e) => e.name);
  } catch (e) {
    if (e instanceof Unauthorized) throw e;
    return (await currentContext()).roles;
  }
}
export const getPanel = async (app, name) => (await call(await inApp(app, `/services/data/ui/panels/${encodeURIComponent(name)}`))).entry[0].content['eai:data'];

export async function savedSearch(app, name, signal) {
  const { entry } = await call(await inApp(app, `/services/saved/searches/${encodeURIComponent(name)}`), { signal });
  const c = entry[0].content;
  return { query: c.search, earliest: c['dispatch.earliest_time'] ?? '', latest: c['dispatch.latest_time'] ?? '' };
}

// Alerts: Splunk scheduled searches, marked by their description.
const MARK = 'urbex-front';
const savedPath = async (name) => `${await userPath('saved/searches')}${name ? `/${encodeURIComponent(name)}` : ''}`;

export async function listAlerts() {
  const { entry = [] } = await call(await savedPath(), { params: { count: 0, search: `description=${MARK}` } });
  return entry.filter((e) => e.content.description === MARK).map((e) => ({ name: e.name, ...e.content }));
}

export async function createAlert({ name, search, earliest, cron, threshold, silence, email }) {
  await call(await savedPath(), {
    method: 'POST',
    params: {
      name, search: normalize(search), description: MARK,
      is_scheduled: 1, cron_schedule: cron, 'dispatch.earliest_time': earliest, 'dispatch.latest_time': 'now',
      alert_type: 'number of events', alert_comparator: 'greater than', alert_threshold: threshold,
      'alert.track': 1, 'alert.severity': 4, 'alert.expires': '7d',
      ...(silence && { 'alert.suppress': 1, 'alert.suppress.period': silence }),
      ...(email && { actions: 'email', 'action.email.to': email, 'action.email.sendresults': 1, 'action.email.inline': 1, 'action.email.maxresults': 20 }),
    },
  });
}

export async function setAlertEnabled(name, enabled) {
  await call(await savedPath(name), { method: 'POST', params: { disabled: enabled ? 0 : 1 } });
}

export async function deleteAlert(name) {
  await call(await savedPath(name), { method: 'DELETE' });
}

/** Triggers kept by Splunk, from the most recent to the oldest. */
export async function firedAlerts(name) {
  const path = `${await userPath('alerts/fired_alerts')}/${encodeURIComponent(name)}`;
  try {
    const { entry = [] } = await call(path, { params: { count: 0 } });
    return entry.map((e) => Number(e.content.trigger_time)).sort((a, b) => b - a);
  } catch (e) {
    if (e instanceof Unauthorized) throw e;
    return []; // Splunk answers 404 as long as the alert has never been triggered.
  }
}

// Known values, for completion.
export async function metadata(signal) {
  const indexes = call('/services/data/indexes', { params: { count: 0 }, signal })
    .then((r) => r.entry.map((e) => e.name).filter((n) => !n.startsWith('_')));
  const values = async (type, field) => {
    const { sid } = await runSearch(`| metadata type=${type} index=* | fields ${field}`, { earliest: '0', latest: 'now' }, { signal });
    return (await getResults(sid, 200, signal)).rows.map((r) => r[field]);
  };
  const [index, host, sourcetype] = await Promise.all([indexes, values('hosts', 'host'), values('sourcetypes', 'sourcetype')]);
  return { index, host, sourcetype };
}
