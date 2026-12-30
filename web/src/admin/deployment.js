// Distribution des applications aux forwarders : ce que montre le serveur de déploiement, et ce qu'il attend, pareils sur Splunk et urbex.

/** Motifs d'une liste, dans l'ordre de leurs numéros. */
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

/** Applications de la classe qui redémarrent le forwarder : chacune peut dire autre chose que sa classe. */
export function restarts(cls, apps) {
  const mine = appsOf(cls, apps);
  const some = mine.filter((a) => yes(a.restartSplunkd)).map((a) => a.name);
  return { some, all: mine.length ? some.length === mine.length : yes(cls.restartSplunkd) };
}

/** Formulaire d'une classe ; sans classe, celui d'une nouvelle. */
export const draftOf = (cls, apps) => ({
  name: cls?.name ?? '',
  include: patternsOf(cls, 'whitelist').join('\n'),
  exclude: patternsOf(cls, 'blacklist').join('\n'),
  machines: cls?.machineTypesFilter ?? '',
  restart: cls ? restarts(cls, apps).all : true,
  apps: cls ? appsOf(cls, apps).map((a) => a.name) : [],
});

/** Clés à envoyer pour une classe. Donner un motif remplace les deux listes : elles partent ensemble, ou pas du tout. */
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

/** Applications à ranger dans la classe ou à y régler, avec leur redémarrage s'il ne vient pas d'elle, et celles à en retirer. */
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

/** Une machine sans nouvelle depuis ce délai est dite silencieuse : trois appels manqués, à une minute par défaut. */
const SILENCE = 200;

/** Machines : les silencieuses et celles en échec d'abord, puis par nom. */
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

/** `deploymentclient.conf` à poser dans `etc/system/local` de la machine. */
export const clientConf = (host) => `[deployment-client]\n\n[target-broker:deploymentServer]\ntargetUri = ${host.trim()}\n`;
