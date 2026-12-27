// Client minimal de l'API REST Splunk (recherche v2).
const KEY = 'splunk.sessionKey';

export class Unauthorized extends Error {}

export const hasSession = () => !!sessionStorage.getItem(KEY);
export const logout = () => sessionStorage.removeItem(KEY);

async function call(path, { method = 'GET', params = {}, signal } = {}) {
  const data = new URLSearchParams({ output_mode: 'json', ...params });
  const inUrl = method === 'GET' || method === 'DELETE';
  const headers = {};
  const key = sessionStorage.getItem(KEY);
  if (key) headers.Authorization = `Splunk ${key}`;
  const res = await fetch(inUrl ? `${path}?${data}` : path, { method, headers, body: inUrl ? undefined : data, signal });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* réponse non JSON */ }
  if (res.status === 401) {
    logout();
    throw new Unauthorized('Identifiants refusés ou session expirée.');
  }
  if (!res.ok) throw new Error(json.messages?.map((m) => m.text).join(' ') || `Erreur ${res.status} de Splunk`);
  return json;
}

export async function login(username, password) {
  logout();
  const { sessionKey } = await call('/services/auth/login', { method: 'POST', params: { username, password } });
  sessionStorage.setItem(KEY, sessionKey);
}

const JOBS = '/services/search/v2/jobs';

export const normalize = (query) => {
  const q = query.trim();
  return q.startsWith('|') || /^search\s/i.test(q) ? q : `search ${q}`;
};

/** Lance une recherche et attend sa fin. Retourne le sid et l'état du job. */
export async function runSearch(search, { earliest, latest }, { signal, onProgress } = {}) {
  const params = { search, earliest_time: earliest, latest_time: latest, status_buckets: 300, adhoc_search_level: 'smart' };
  // Sans signal : il faut le sid pour pouvoir annuler le job côté Splunk.
  const { sid } = await call(JOBS, { method: 'POST', params });
  try {
    for (let delay = 150; ; delay = Math.min(delay * 1.5, 1000)) {
      signal?.throwIfAborted();
      const { entry } = await call(`${JOBS}/${sid}`, { signal });
      const job = entry?.[0]?.content;
      if (job?.isFailed) throw new Error(job.messages?.map((m) => m.text).join(' ') || 'La recherche a échoué.');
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
  call(`${JOBS}/${sid}/events`, { params: { offset, count }, signal }).then((r) => r.results ?? []);

export const getResults = (sid, count, signal) =>
  call(`${JOBS}/${sid}/results`, { params: { count }, signal }).then((r) => ({
    fields: (r.fields ?? []).map((f) => f.name ?? f),
    rows: r.results ?? [],
  }));

export const getFieldSummary = (sid, signal) =>
  call(`${JOBS}/${sid}/summary`, { params: { top_count: 10, min_freq: 0.05 }, signal }).then((r) => r.fields ?? {});

// Tableaux de bord : vues Simple XML de l'utilisateur, dans l'app « search ».
async function userPath(resource) {
  const { entry } = await call('/services/authentication/current-context');
  return `/servicesNS/${encodeURIComponent(entry[0].content.username)}/search/${resource}`;
}
const viewsPath = () => userPath('data/ui/views');

export async function listViews(prefix) {
  const { entry = [] } = await call(await viewsPath(), { params: { count: 0, search: `name=${prefix}*` } });
  return entry.filter((e) => e.name.startsWith(prefix)).map((e) => ({ name: e.name, xml: e.content['eai:data'] }));
}

export async function createView(name, xml) {
  await call(await viewsPath(), { method: 'POST', params: { name, 'eai:data': xml } });
}

export async function updateView(name, xml) {
  await call(`${await viewsPath()}/${encodeURIComponent(name)}`, { method: 'POST', params: { 'eai:data': xml } });
}

export async function deleteView(name) {
  await call(`${await viewsPath()}/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

// Alertes : recherches planifiées de Splunk, marquées par leur description.
const MARK = 'urbex-front';
const savedPath = async (name) => `${await userPath('saved/searches')}${name ? `/${encodeURIComponent(name)}` : ''}`;

export async function listAlerts() {
  const { entry = [] } = await call(await savedPath(), { params: { count: 0, search: `description=${MARK}` } });
  return entry.filter((e) => e.content.description === MARK).map((e) => ({ name: e.name, ...e.content }));
}

export async function createAlert({ name, search, earliest, cron, threshold }) {
  await call(await savedPath(), {
    method: 'POST',
    params: {
      name, search: normalize(search), description: MARK,
      is_scheduled: 1, cron_schedule: cron, 'dispatch.earliest_time': earliest, 'dispatch.latest_time': 'now',
      alert_type: 'number of events', alert_comparator: 'greater than', alert_threshold: threshold,
      'alert.track': 1, 'alert.severity': 4, 'alert.expires': '7d',
    },
  });
}

export async function setAlertEnabled(name, enabled) {
  await call(await savedPath(name), { method: 'POST', params: { disabled: enabled ? 0 : 1 } });
}

export async function deleteAlert(name) {
  await call(await savedPath(name), { method: 'DELETE' });
}

/** Déclenchements conservés par Splunk, du plus récent au plus ancien. */
export async function firedAlerts(name) {
  const path = `${await userPath('alerts/fired_alerts')}/${encodeURIComponent(name)}`;
  try {
    const { entry = [] } = await call(path, { params: { count: 0 } });
    return entry.map((e) => Number(e.content.trigger_time)).sort((a, b) => b - a);
  } catch (e) {
    if (e instanceof Unauthorized) throw e;
    return []; // Splunk répond 404 tant que l'alerte n'a jamais été déclenchée.
  }
}

// Valeurs connues, pour la complétion.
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
