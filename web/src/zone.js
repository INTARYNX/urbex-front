// Time zone of the account (Splunk's `tz`); without it, dates follow that of the browser.
const KEY = 'splunk.tz';

function known(tz) {
  try {
    return tz && new Intl.DateTimeFormat('en', { timeZone: tz }) ? tz : undefined;
  } catch {
    return undefined;
  }
}

/** Read at load time: changing time zone reloads the page, like changing language. */
export let timeZone = known(globalThis.sessionStorage?.getItem(KEY));
let clock;

export function setZone(tz) {
  timeZone = known(tz);
  clock = undefined;
  if (tz) globalThis.sessionStorage?.setItem(KEY, tz);
  else globalThis.sessionStorage?.removeItem(KEY);
}

/** Chosen value, even if this browser does not know it. */
export const chosenZone = () => globalThis.sessionStorage?.getItem(KEY) ?? '';

/** Time zones to offer; `current` is always there, even unknown to this browser. */
export const zoneNames = (current) => [...new Set(['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? []), current])].filter(Boolean).sort();

/** Offset from universal time at this instant, in milliseconds. */
export function offset(ms) {
  if (!timeZone) return -new Date(ms).getTimezoneOffset() * 60000;
  clock ??= new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(clock.formatToParts(ms).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** Date whose UTC fields carry the wall clock time of the instant. */
export const toWall = (ms) => new Date(ms + offset(ms));

/** Instant of a wall clock time: the second one if it exists twice, like Splunk; shifted accordingly if it does not exist. */
export function fromWall(wall) {
  const w = Number(wall);
  const [before, after] = [w - offset(w - 86400e3), w - offset(w + 86400e3)];
  return [after, before].find((t) => t + offset(t) === w) ?? before;
}

/** Wall clock time for a `datetime-local` field, and back. */
export const toInput = (ms) => toWall(ms).toISOString().slice(0, 19);
export const fromInput = (text) => fromWall(Date.parse(`${text}Z`));
