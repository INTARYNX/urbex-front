// État d'un tableau ouvert : ses jetons et ses recherches.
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

// Splunk limite les recherches simultanées d'un compte.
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
  // Deux jeux de jetons, comme Splunk : ce qui s'affiche suit la saisie,
  // les recherches attendent l'envoi.
  draft = $state({});
  sent = $state({});
  started = $state(false);
  allowed = $state(false);
  risky = $state([]);
  tick = $state(0);
  notice = $state('');
  // <style> des panneaux lus à part (`<panel ref>`).
  styles = $state.raw([]);
  // Ce que les scripts du tableau changent : réglages et cellules, par élément.
  changes = $state.raw({});
  renderers = $state.raw({});
  sheets = $state.raw([]);
  /** Prises sur les scripts en marche, `null` sans script. */
  scripts = null;
  /** Morceaux du tableau encore en route. */
  loading = [];
  results = new Map();
  searches = new SvelteMap();
  inputs = {};

  /** `finished` : recherches déjà faites, reprises après une modification du tableau. */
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

  // `own` : contient, sans prendre `constructor` ou `toString` pour des jetons.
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

  /** Attend l'accord de la personne pour une commande qui écrit ou agit. */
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

  /** Texte affiché : un jeton absent y reste écrit. */
  text = (text) => this.resolve(text).text;

  shown({ depends, rejects }) {
    const present = (n) => this.get(n) !== undefined;
    return names(depends).every(present) && !names(rejects).some(present);
  }

  /** Un panneau dont tout le contenu est caché ne prend pas de place. */
  filled(panel) {
    return this.shown(panel) && (!!panel.ref || !!panel.title || panel.items.some((i) => this.shown(i)));
  }

  /** Joue la première règle qui convient. `context` porte `value`, `click.value`, `job.*`… */
  run(rules, context, fields = []) {
    untrack(() => {
      // Une règle voit ce que la précédente vient d'écrire.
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

  /** Écrire « form.x » change aussi la saisie x. */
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
 * Suit une recherche du tableau : la relance quand ses jetons changent.
 * À appeler pendant la création d'un composant.
 */
export function createSearch(board, def, { events = 0, rows = ROWS } = {}) {
  let saved = $state.raw(null);
  const state = $state({ status: 'idle', progress: 0, missing: [], error: '', messages: [], sid: '', post: '', total: 0 });
  let data = $state.raw(null);
  let job = $state.raw(null);
  let again = $state(0);
  let first = true;

  const parent = $derived(def?.base ? board.searches.get(def.base) : null);
  // Texte : la recherche ne repart que si sa forme finale change.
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
  const base = $derived(parent ? JSON.stringify([parent.status, parent.sid, parent.post, parent.error, parent.missing, parent.progress]) : '');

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
      if (up && up[0] !== 'done') return void Object.assign(state, { status: up[0], error: up[3], missing: [], progress: up[5] });
      if (!p.query && !parent) return;
      const controller = new AbortController();
      if (parent) follow(p, up, controller.signal).catch((e) => fail(e, controller.signal));
      else launch(p, controller.signal).catch((e) => fail(e, controller.signal));
      return () => controller.abort();
    });
  });

  async function launch(p, signal) {
    const spl = splunk.normalize(p.query);
    Object.assign(state, { status: 'running', progress: 0, missing: [], error: '', query: p.query, earliest: p.earliest, latest: p.latest });
    board.scripts?.search(def, 'start', result);
    if (RISKY.test(spl) && !board.allowed) {
      const command = spl.match(RISKY)[1];
      if (!board.risky.includes(command)) board.risky.push(command);
      return void Object.assign(state, { status: 'blocked', error: command });
    }
    const key = JSON.stringify([spl, p.earliest, p.latest, def.sampleRatio]);
    const known = first && board.finished?.get(key);
    first = false;
    if (known) {
      // Le résultat a pu expirer sur le serveur : on relance alors.
      try { return await finish(known, signal); } catch (e) { signal.throwIfAborted(); if (e instanceof splunk.Unauthorized) throw e; }
    }
    const release = await slot(signal);
    try {
      const { sid, job } = await splunk.runSearch(spl, { earliest: p.earliest, latest: p.latest }, {
        signal, app: board.app, sampleRatio: def.sampleRatio, onProgress(v) { state.progress = v; board.scripts?.search(def, 'progress', result); },
      });
      board.finished?.set(key, { sid, post: '', job, spl });
      await finish({ sid, post: '', job, spl }, signal);
    } finally {
      release();
    }
  }

  async function follow(p, up, signal) {
    const post = [up[2], p.query.replace(/^\|/, '')].map((s) => s.trim()).filter(Boolean).join(' | ');
    Object.assign(state, { status: 'running', missing: [], error: '', query: [parent.query, p.query.replace(/^\|?/, '|')].join(' '), earliest: parent.earliest, latest: parent.latest });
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
    data = extra ? { ...next, rows: extra } : next;
    const total = post ? next.rows.length : Number((extra ? found?.eventCount : found?.resultCount) ?? next.rows.length);
    Object.assign(state, { status: 'done', sid, post, total, messages: (found?.messages ?? []).filter((m) => /WARN|ERROR|FATAL/.test(m.type)) });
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
    if (!def?.refresh || state.status !== 'done') return;
    const timer = setTimeout(() => again++, def.refresh * 1000);
    return () => clearTimeout(timer);
  });

  const result = {
    get job() { return job; },
    get status() { return state.status; }, get progress() { return state.progress; }, get missing() { return state.missing; },
    get error() { return state.error; }, get messages() { return state.messages; }, get sid() { return state.sid; }, get post() { return state.post; },
    get query() { return state.query; }, get earliest() { return state.earliest; }, get latest() { return state.latest; },
    // Bornes de la recherche en secondes, comme `$earliest$` et `$latest$` d'un clic.
    get range() { return ['earliestTime', 'latestTime'].map((k, i) => { const t = Date.parse(job?.[k]) / 1000; return t > 0 ? String(t) : i ? state.latest || 'now' : state.earliest || '0'; }); },
    get data() { return data; }, get total() { return state.total; },
    refresh: () => again++,
  };
  if (def) board.results.set(def, result);
  if (def?.id) untrack(() => board.searches.set(def.id, result));
  return result;
}
