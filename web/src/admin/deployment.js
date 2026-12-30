// Distribution of applications to forwarders: what the deployment server shows, and what it expects, the same on Splunk and urbex.

/** Patterns of a list, in the order of their numbers. */
export const patternsOf = (cls, list) =>
  Object.entries(cls ?? {})
    .map(([k, v]) => [k.match(new RegExp(`^${list}\\.(\\d+)$`))?.[1], v])
    .filter(([n, v]) => n !== undefined && v)
    .sort(([a], [b]) => a - b)
    .map(([, v]) => v);

const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export const yes = (v) => v === true || v === 1 || ['1', 'true'].includes(String(v));

const appsOf = (cls, apps) => apps.filter((a) => a.serverclasses.includes(cls.name));

/** Applications of the class that restart the forwarder: each may say something else than its class. */
export function restarts(cls, apps) {
  const mine = appsOf(cls, apps);
  const some = mine.filter((a) => yes(a.restartSplunkd)).map((a) => a.name);
  return { some, all: mine.length ? some.length === mine.length : yes(cls.restartSplunkd) };
}

/** Form of a class; without a class, that of a new one. */
export const draftOf = (cls, apps) => ({
  name: cls?.name ?? '',
  include: patternsOf(cls, 'whitelist').join('\n'),
  exclude: patternsOf(cls, 'blacklist').join('\n'),
  machines: cls?.machineTypesFilter ?? '',
  restart: cls ? restarts(cls, apps).all : true,
  apps: cls ? appsOf(cls, apps).map((a) => a.name) : [],
});

/** Keys to send for a class. Giving a pattern replaces both lists: they go together, or not at all. */
export function classValues(draft, cls, apps) {
  const [include, exclude] = [lines(draft.include), lines(draft.exclude)];
  const values = {};
  if (!cls || !same(include, patternsOf(cls, 'whitelist')) || !same(exclude, patternsOf(cls, 'blacklist'))) {
    include.forEach((v, i) => (values[`whitelist.${i}`] = v));
    exclude.forEach((v, i) => (values[`blacklist.${i}`] = v));
    if (cls && !include.length && !exclude.length) values['whitelist.0'] = '';
  }
  const machines = draft.machines.trim();
  if (machines !== (cls?.machineTypesFilter ?? '')) values.machineTypesFilter = machines;
  if (!cls || draft.restart !== restarts(cls, apps).all) values.restartSplunkd = draft.restart ? 1 : 0;
  return values;
}

/** Applications to put in the class or to set there, with their restart if it does not come from it, and those to remove from it. */
export function appChanges(draft, cls, apps) {
  const old = draftOf(cls, apps);
  const changed = draft.restart !== old.restart;
  const inherited = !cls || changed ? draft.restart : yes(cls.restartSplunkd);
  const some = cls ? restarts(cls, apps).some : [];
  const set = draft.apps
    .filter((a) => !old.apps.includes(a) || (changed && some.includes(a) !== draft.restart))
    .map((name) => ({ name, ...((old.apps.includes(name) || inherited !== draft.restart) && { restart: draft.restart }) }));
  return { set, remove: old.apps.filter((a) => !draft.apps.includes(a)) };
}

/** A machine without news for this long is said silent: three missed calls, at one minute by default. */
const SILENCE = 200;

/** Machines: the silent ones and those in failure first, then by name. */
export const machines = (clients, now) =>
  clients
    .map((c) => {
      const apps = Object.entries(c.applications ?? {}).map(([name, a]) => {
        const state = String(a.result).toLowerCase() === 'ok' ? 'ok' : a.result ? 'failed' : 'unknown';
        return { name, state, reason: String(a.failedReason ?? '').replace(/^'(.*)'$/, '$1') };
      });
      return { ...c, apps, classes: Object.keys(c.serverClasses ?? {}), last: Number(c.lastPhoneHomeTime), silent: now - Number(c.lastPhoneHomeTime) > SILENCE, failed: apps.some((a) => a.state === 'failed') };
    })
    .sort((a, b) => b.silent - a.silent || b.failed - a.failed || String(a.hostname).localeCompare(String(b.hostname)));

/** `deploymentclient.conf` to put in the machine's `etc/system/local`. */
export const clientConf = (host) => `[deployment-client]\n\n[target-broker:deploymentServer]\ntargetUri = ${host.trim()}\n`;
