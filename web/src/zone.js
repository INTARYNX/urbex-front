// Fuseau du compte (`tz` de Splunk) ; sans lui, les dates suivent celui du navigateur.
const KEY = 'splunk.tz';

function known(tz) {
  try {
    return tz && new Intl.DateTimeFormat('en', { timeZone: tz }) ? tz : undefined;
  } catch {
    return undefined;
  }
}

/** Lu au chargement : changer de fuseau recharge la page, comme changer de langue. */
export let timeZone = known(globalThis.sessionStorage?.getItem(KEY));
let clock;

export function setZone(tz) {
  timeZone = known(tz);
  clock = undefined;
  if (tz) globalThis.sessionStorage?.setItem(KEY, tz);
  else globalThis.sessionStorage?.removeItem(KEY);
}

/** Valeur choisie, même si ce navigateur ne la connaît pas. */
export const chosenZone = () => globalThis.sessionStorage?.getItem(KEY) ?? '';

/** Fuseaux à proposer ; `current` y est toujours, même inconnu de ce navigateur. */
export const zoneNames = (current) => [...new Set(['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? []), current])].filter(Boolean).sort();

/** Écart à l'heure universelle à cet instant, en millisecondes. */
export function offset(ms) {
  if (!timeZone) return -new Date(ms).getTimezoneOffset() * 60000;
  clock ??= new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(clock.formatToParts(ms).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** Date dont les champs UTC portent l'heure murale de l'instant. */
export const toWall = (ms) => new Date(ms + offset(ms));

/** Instant d'une heure murale : le second si elle existe deux fois, comme Splunk ; décalée d'autant si elle n'existe pas. */
export function fromWall(wall) {
  const w = Number(wall);
  const [before, after] = [w - offset(w - 86400e3), w - offset(w + 86400e3)];
  return [after, before].find((t) => t + offset(t) === w) ?? before;
}

/** Heure murale pour un champ `datetime-local`, et retour. */
export const toInput = (ms) => toWall(ms).toISOString().slice(0, 19);
export const fromInput = (text) => fromWall(Date.parse(`${text}Z`));
