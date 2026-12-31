// State of an open dashboard: its tokens and its searches.
import { locale, tr } from '../i18n.js';
import { getContext, setContext, untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { RISKY } from '../requete.js';
import * as splunk from '../splunk.js';
import { evaluate, matches } from './evaluate.js';
import { names, substitute } from './tokens.js';

const KEY = Symbol('board');
export const useBoard = () => getContext(KEY);

const ROWS = 1000;

// Splunk limits the simultaneous searches of an account.
const queue = [];
let running = 0;
async function slot(signal) {
  if (running >= 5) await new Promise((r) => queue.push(r));
  running++;
  let free = false;
  const release = () => { if (!free) { free = true; running--; queue.shift()?.(); } };
  if (signal.aborted) { release(); signal.throwIfAborted(); }
  return release;
}

export class Board {
  // Two sets of tokens, like Splunk: what is displayed follows the input,
  // searches wait for the submit.
  draft = $state({});
  sent = $state({});
  started = $state(false);
  allowed = $state(false);
  risky = $state([]);
  tick = $state(0);
  // Automatic refresh: `every` is the reader's choice in seconds (0: none, null: as
  // written in the dashboard). `still` while the dashboard is being edited.
  every = $state(null);
  still = $state(false);
  notice = $state('');
  // <style> of panels read apart (`<panel ref>`).
  styles = $state.raw([]);
  // What the scripts of the dashboard change: settings and cells, per element.
  changes = $state.raw({});
  renderers = $state.raw({});
  sheets = $state.raw([]);
  /** Holds on the running scripts, `null` without scripts. */
  scripts = null;
  /** Pieces of the dashboard still on the way. */
  loading = [];
  results = new Map();
  searches = new SvelteMap();
  inputs = {};

  /** `finished`: searches already done, taken up again after a modification of the dashboard. */
  constructor({ model, app, name, user, params, navigate, onexpired, finished }) {
    Object.assign(this, { model, app, name, user, params, navigate, onexpired, finished });
    this.env = { user, app, page: name, locale, product: 'enterprise', version: '10' };
    for (const [k, v] of params) if (!k.startsWith('form.')) this.set(k, v);
    if (!('earliest' in this.draft) && !('latest' in this.draft)) {
      this.set('earliest', '0');
      this.set('latest', '');
    }
    this.run(model.init, {});
    setContext(KEY, this);
  }

  // `own`: contains, without taking `constructor` or `toString` for tokens.
  get(name, tokens = this.draft) {
    if (name.startsWith('env:')) return this.env[name.slice(4)];
    return Object.hasOwn(tokens, name) ? tokens[name] : undefined;
  }

  set(name, value) {
    this.draft[name] = this.sent[name] = value;
  }

  unset(name) {
    for (const t of [this.draft, this.sent]) {
      delete t[name];
      for (const k of Object.keys(t)) if (k.startsWith(`${name}.`)) delete t[k];
    }
  }

  submit() {
    for (const k of Object.keys(this.sent)) if (!(k in this.draft)) delete this.sent[k];
    Object.assign(this.sent, this.draft);
    this.started = true;
  }

  /** Waits for the person's consent for a command that writes or acts. */
  permit(command, signal) {
    if (this.allowed) return true;
    if (!this.risky.includes(command)) this.risky.push(command);
    return new Promise((ok) => {
      this.asked.push(() => ok(true));
      signal.addEventListener('abort', () => ok(false));
    });
  }
  asked = [];
  allow() {
    this.allowed = true;
    for (const f of this.asked.splice(0)) f();
  }

  resolve(text, tokens) {
    return substitute(text, (n) => this.get(n, tokens));
  }

  /** Displayed text: an absent token stays written in it. */
  text = (text) => this.resolve(text).text;

  shown({ depends, rejects }) {
    const present = (n) => this.get(n) !== undefined;
    return names(depends).every(present) && !names(rejects).some(present);
  }

  /** A panel whose whole content is hidden takes no room. */
  filled(panel) {
    return this.shown(panel) && (!!panel.ref || !!panel.title || panel.items.some((i) => this.shown(i)));
  }

  /** Plays the first rule that fits. `context` carries `value`, `click.value`, `job.*`… */
  run(rules, context, fields = []) {
    untrack(() => {
      // A rule sees what the previous one has just written.
      const get = (n) => (Object.hasOwn(context, n) ? context[n] : this.get(n));
      const rule = rules.find((r) => {
        if (r.match) return this.attempt(() => matches(r.match, get)) ?? false;
        if (r.value !== null && r.value !== undefined) return r.value === '*' || r.value === String(context.value ?? '');
        if (r.label) return r.label === '*' || r.label === String(context.label ?? '');
        if (r.field) return r.field.split(',').some((f) => f.trim() === '*' || fields.includes(f.trim()));
        return true;
      });
      for (const a of rule?.actions ?? []) {
        if (a.type === 'unset') {
          this.unset(a.token);
          this.sync(a.token, undefined);
        }
        else if (a.type === 'link') this.follow(substitute(a.text, get, { filter: /^\$[^$]+\$$/.test(a.text) ? 'n' : 'u' }).text, a.target);
        else {
          const value = a.type === 'eval' ? this.attempt(() => evaluate(a.text, get)) : a.prefix + substitute(a.text, get).text + a.suffix;
          if (value !== undefined) this.assign(a.token, value);
        }
      }
    });
  }

  /** Writing "form.x" also changes input x. */
  assign(name, value) {
    this.set(name, value);
    this.sync(name, value);
  }

  sync(name, value) {
    if (!name.startsWith('form.')) return;
    const token = name.slice(5);
    const input = this.inputs[token] ?? this.inputs[token.replace(/\.(earliest|latest)$/, '')];
    input?.(value, token);
  }

  attempt(f) {
    try {
      return f();
    } catch (e) {
      this.notice = e.message;
      return undefined;
    }
  }

  follow(url, target) {
    const outside = /^https?:\/\//i.test(url);
    if (outside) return void window.open(url, '_blank', 'noopener,noreferrer');
    const m = url.match(/^(?:\/[a-z]{2}-[A-Z]{2})?(?:\/app\/([\w.-]+)\/|\.?\/?)([\w.-]+)(?:\?([^#]*))?(?:#.*)?$/);
    if (!m || /^[a-z]+:/i.test(url)) return void (this.notice = tr('This link only exists in Splunk Web: {url}', { url: url.slice(0, 200) }));
    const params = new URLSearchParams((m[3] ?? '').replace(/\+/g, '%2B').replace(/%(?![0-9a-fA-F]{2})/g, '%25'));
    this.navigate({ app: m[1] ?? this.app, name: m[2], params, blank: target === '_blank' });
  }
}

/**
 * Follows a search of the dashboard: relaunches it when its tokens change.
 * To be called during the creation of a component.
 */
export function createSearch(board, def, { events = 0, rows = ROWS } = {}) {
  let saved = $state.raw(null);
  const state = $state({ status: 'idle', quiet: false, progress: 0, missing: [], error: '', messages: [], sid: '', post: '', total: 0 });
  let data = $state.raw(null);
  let job = $state.raw(null);
  let again = $state(0);
  let first = true;
  // What the displayed result answers, to tell a re-read from a new question.
  let answered = '';

  const parent = $derived(def?.base ? board.searches.get(def.base) : null);
  // Text: the search only starts again if its final form changes.
  const plan = $derived.by(() => {
    if (!def) return '';
    if (!board.started) return JSON.stringify({ early: true });
    const missing = [];
    const fill = (t) => { const r = board.resolve(t, board.sent); missing.push(...r.missing); return r.text.trim(); };
    const source = def.ref ? saved : def;
    if (def.ref && !saved) return JSON.stringify({ wait: true });
    const changed = board.changes[def.id || def.auto] ?? {};
    const query = fill(changed.search ?? (def.ref ? source.query.replaceAll('$', '$$$$') : def.query));
    const earliest = changed.earliest_time ?? def.earliest ?? source.earliest ?? '$earliest$';
    const latest = changed.latest_time ?? def.latest ?? source.latest ?? '$latest$';
    return JSON.stringify({ query, earliest: fill(earliest), latest: fill(latest), missing, closed: !board.shown(def) });
  });
  const base = $derived(parent ? JSON.stringify([parent.status, parent.sid, parent.post, parent.error, parent.missing, parent.progress, parent.quiet]) : '');

  $effect(() => {
    if (!def?.ref) return;
    const controller = new AbortController();
    splunk.savedSearch(def.app || board.app, def.ref, controller.signal).then((s) => (saved = s), (e) => fail(e, controller.signal));
    return () => controller.abort();
  });

  function fail(e, signal) {
    if (signal?.aborted) return;
    if (e instanceof splunk.Unauthorized) board.onexpired(e.message);
    Object.assign(state, { status: 'error', error: e.message });
    board.scripts?.search(def, 'error', result);
    fire(['error', 'fail', 'cancelled'], { 'job.resultCount': 0 });
  }

  const fire = (kinds, context) => {
    for (const h of def.handlers) if (kinds.includes(h.event)) board.run(h.rules, context);
  };

  $effect(() => {
    if (!def || !plan) return;
    again;
    board.tick;
    const p = JSON.parse(plan);
    const up = base && JSON.parse(base);
    if (p.wait) return;
    if (p.early) return void untrack(() => Object.assign(state, { status: 'waiting', missing: [] }));
    return untrack(() => {
      if (p.closed) return void Object.assign(state, { status: 'idle' });
      const missing = [...new Set([...p.missing, ...(up ? up[4] : [])])];
      if (missing.length) {
        data = null;
        return void Object.assign(state, { status: 'waiting', missing });
      }
      if (def.base && !parent) return void Object.assign(state, { status: 'error', error: tr('The base search “{name}” does not exist.', { name: def.base }) });
      if (up && up[0] !== 'done') return void Object.assign(state, { status: up[0], quiet: up[6], error: up[3], missing: [], progress: up[5] });
      if (!p.query && !parent) return;
      const controller = new AbortController();
      if (parent) follow(p, up, controller.signal).catch((e) => fail(e, controller.signal));
      else launch(p, controller.signal).catch((e) => fail(e, controller.signal));
      return () => controller.abort();
    });
  });

  async function launch(p, signal) {
    const spl = splunk.normalize(p.query);
    const key = JSON.stringify([spl, p.earliest, p.latest, def.sampleRatio]);
    // Reading the same thing again changes nothing on screen until the answer differs.
    const quiet = key === answered && (state.status === 'done' || state.quiet);
    Object.assign(state, { status: 'running', quiet, progress: 0, missing: [], error: '', query: p.query, earliest: p.earliest, latest: p.latest });
    board.scripts?.search(def, 'start', result);
    if (RISKY.test(spl) && !board.allowed) {
      const command = spl.match(RISKY)[1];
      if (!board.risky.includes(command)) board.risky.push(command);
      return void Object.assign(state, { status: 'blocked', error: command });
    }
    const known = first && board.finished?.get(key);
    first = false;
    if (known) {
      // The result may have expired on the server: then relaunch.
      try { return await finish(known, signal); } catch (e) { signal.throwIfAborted(); if (e instanceof splunk.Unauthorized) throw e; }
    }
    const release = await slot(signal);
    try {
      const { sid, job } = await splunk.runSearch(spl, { earliest: p.earliest, latest: p.latest }, {
        signal, app: board.app, sampleRatio: def.sampleRatio, onProgress(v) { state.progress = v; board.scripts?.search(def, 'progress', result); },
      });
      board.finished?.set(key, { sid, post: '', job, spl });
      await finish({ sid, post: '', job, spl }, signal);
      answered = key;
    } finally {
      release();
    }
  }

  async function follow(p, up, signal) {
    const post = [up[2], p.query.replace(/^\|/, '')].map((s) => s.trim()).filter(Boolean).join(' | ');
    Object.assign(state, { status: 'running', quiet: parent.quiet, missing: [], error: '', query: [parent.query, p.query.replace(/^\|?/, '|')].join(' '), earliest: parent.earliest, latest: parent.latest });
    board.scripts?.search(def, 'start', result);
    await finish({ sid: up[1], post, job: parent.job }, signal);
  }

  async function finish({ sid, post, job: found, spl }, signal) {
    const listing = events && !post && !found?.reportSearch && !/^\|/.test(spl ?? '');
    const count = events || rows || (def.handlers.length ? 1 : 0);
    const [next, extra] = await Promise.all([
      count ? splunk.getResults(sid, count, signal, { app: board.app, post }) : { fields: [], rows: [] },
      listing ? splunk.getEvents(sid, 0, events, signal) : null,
    ]);
    if (signal.aborted) return;
    job = found;
    const read = extra ? { ...next, rows: extra } : next;
    // The same rows again: nothing is drawn again.
    if (JSON.stringify(read) !== JSON.stringify(data)) data = read;
    const total = post ? next.rows.length : Number((extra ? found?.eventCount : found?.resultCount) ?? next.rows.length);
    Object.assign(state, { status: 'done', quiet: false, sid, post, total, messages: (found?.messages ?? []).filter((m) => /WARN|ERROR|FATAL/.test(m.type)) });
    board.scripts?.search(def, 'done', result);
    const context = { 'job.sid': sid };
    for (const [k, v] of Object.entries(found ?? {})) if (typeof v !== 'object') context[`job.${k}`] = v;
    context['job.resultCount'] = total;
    for (const [k, v] of Object.entries(next.rows[0] ?? {})) context[`result.${k}`] = [v].flat().join(',');
    fire(['progress', 'preview', 'done', 'finalized'], context);
  }

  $effect(() => {
    if (board.allowed && state.status === 'blocked') again++;
  });

  $effect(() => {
    if (!def || board.still || state.status !== 'done') return;
    const chosen = board.every;
    // The reader's choice never repeats a search that writes, and leaves the others
    // to the search they are built on.
    if (chosen && !def.refresh && (def.base || RISKY.test(untrack(() => state.query)))) return;
    const seconds = chosen ?? def.refresh;
    if (!seconds) return;
    const timer = setTimeout(() => again++, seconds * 1000);
    return () => clearTimeout(timer);
  });

  const result = {
    get job() { return job; },
    get status() { return state.status; }, get quiet() { return state.status === 'running' && state.quiet; }, get progress() { return state.progress; }, get missing() { return state.missing; },
    get error() { return state.error; }, get messages() { return state.messages; }, get sid() { return state.sid; }, get post() { return state.post; },
    get query() { return state.query; }, get earliest() { return state.earliest; }, get latest() { return state.latest; },
    // Bounds of the search in seconds, like `$earliest$` and `$latest$` of a click.
    get range() { return ['earliestTime', 'latestTime'].map((k, i) => { const t = Date.parse(job?.[k]) / 1000; return t > 0 ? String(t) : i ? state.latest || 'now' : state.earliest || '0'; }); },
    get data() { return data; }, get total() { return state.total; },
    refresh: () => again++,
  };
  if (def) board.results.set(def, result);
  if (def?.id) untrack(() => board.searches.set(def.id, result));
  return result;
}
