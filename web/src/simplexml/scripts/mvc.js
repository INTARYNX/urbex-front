// Les objets que les scripts d'un tableau attendent : jetons, recherches, éléments et cellules.
// Écrit d'après la documentation publique de Splunk ; aucun code ne vient de SplunkJS.
import * as splunk from '../../splunk.js';
import { locale, tr } from '../../i18n.js';
import { RISKY } from '../../requete.js';
import { TOKEN, substitute } from '../tokens.js';

const present = (v) => v !== undefined && v !== null;
const flat = (v) => (Array.isArray(v) ? v.join(',') : v);
const edge = (t) => (present(t) ? String(t) : undefined);

/** `report(texte)` montre un problème à la personne, sans arrêter le tableau. */
export function createMvc({ board, model, $, _, Backbone, report }) {
  const { Model, Collection, View, Events } = Backbone;
  const put = Model.prototype.set;

  // ---- Jetons : les modèles du script et ceux du tableau disent toujours la même chose.
  const Tokens = Model.extend({
    initialize(attributes, { store }) { this.store = store; },
    set(key, value, options) {
      if (!this.store || !present(key)) return put.call(this, key, value, options);
      const [attributes, o] = typeof key === 'object' ? [key instanceof Model ? key.attributes : key, value] : [{ [key]: value }, options];
      for (const [k, v] of Object.entries(attributes)) {
        const next = o?.unset || !present(v) ? undefined : flat(v);
        if (this.store.tokens()[k] !== next) this.store.write(k, next);
      }
      pull(o);
      return this;
    },
  });
  const write = (name) => (k, v) => {
    if (v === undefined) delete board[name][k];
    else board[name][k] = v;
    // Écrire « form.x » change la saisie x, qui écrit à son tour ses jetons.
    if (name === 'draft') board.sync(k, v);
  };
  const tokens = Object.fromEntries([['default', 'draft'], ['submitted', 'sent']].map(([name, key]) => [name, new Tokens({ ...board[key] }, { store: { tokens: () => board[key], write: write(key) } })]));

  /** Reporte les jetons du tableau dans les modèles, qui préviennent le script. */
  function pull(options) {
    for (const m of Object.values(tokens)) {
      const now = { ...m.store.tokens() };
      const gone = Object.keys(m.attributes).filter((k) => !(k in now));
      if (gone.length) put.call(m, Object.fromEntries(gone.map((k) => [k, undefined])), { ...options, unset: true });
      put.call(m, now, { ...options, unset: false });
    }
  }
  const submit = () => { board.submit(); pull(); };

  /** Texte où `$x$`, `$default:x$` et `$submitted:x$` sont remplacés ; `null` s'il manque un jeton. */
  function fill(text, space = 'default') {
    const { text: out, missing } = substitute(text, (name) => {
      const [, from, key] = name.match(/^(?:(default|submitted|env):)?(.*)$/);
      return from === 'env' ? board.get(name) : tokens[from ?? space].get(key);
    });
    return missing.length ? null : out;
  }

  // ---- Recherches
  const Results = Model.extend({
    initialize(attributes, { manager, kind, options }) { Object.assign(this, { manager, kind, options: { count: 1000, offset: 0, output_mode: 'json_rows', ...options } }); },
    async load() {
      const { manager, kind, options } = this;
      const { count, offset } = options;
      const n = Number(count) || 50000;
      const found = kind === 'events'
        ? await splunk.getEvents(manager.sid, offset, n).then((rows) => ({ rows, fields: [...new Set(rows.flatMap(Object.keys))] }))
        : await splunk.getResults(manager.sid, n + Number(offset), undefined, { app: board.app, post: [manager.post, options.search].filter(Boolean).join(' | ') || undefined }).then((r) => ({ ...r, rows: r.rows.slice(offset) }));
      if (stopped) return;
      this.found = found;
      this.trigger('data', this, this.data());
      this.trigger('change', this);
    },
    hasData() { return !!this.found?.rows.length; },
    data() {
      if (!this.found) return undefined;
      const { fields, rows } = this.found;
      if (this.options.output_mode === 'json') return { fields: fields.map((name) => ({ name })), results: rows };
      if (this.options.output_mode === 'json_cols') return { fields, columns: fields.map((f) => rows.map((r) => r[f] ?? null)) };
      return { fields, rows: rows.map((r) => fields.map((f) => r[f] ?? null)) };
    },
    collection() { return new Collection(this.found?.rows ?? []); },
    destroy() { this.stopListening(); this.off(); },
  });

  /** Commun aux recherches du tableau et à celles d'un script. */
  const Manager = Model.extend({
    constructor: function (options = {}, { tokens: live = false, tokenNamespace = 'default' } = {}) {
      Object.assign(this, { live, space: tokenNamespace, models: [], name: options.name ?? options.id, id: options.id });
      this.settings = new Model(options);
      this.query = this.settings;
      this.listenTo(this.settings, 'change', () => this.changed());
      this.initialize(options);
      if (options.id) register(options.id, this);
    },
    initialize() {},
    get(k) { return k === 'data' ? this.state : this.settings.get(k); },
    set(...a) { this.settings.set(...a); return this; },
    data(kind = 'results', options) {
      if (!['results', 'preview', 'events'].includes(kind)) throw new Error(tr('The “{name}” data of a search is not supported.', { name: kind }));
      const m = new Results({}, { manager: this, kind, options });
      this.models.push(m);
      if (this.done) this.fetch(m);
      return m;
    },
    fetch(m) { m.load().catch((e) => !stopped && report(e.message)); },
    /** Annonce une étape comme le fait Splunk ; `job` : état de la recherche. */
    tell(kind, job, message) {
      if (stopped) return;
      this.done = kind === 'done';
      this.job = this.sid ? { sid: this.sid } : null;
      this.state = { ...job, sid: this.sid, name: this.name };
      const state = { name: this.name, sid: this.sid, content: { ...job, sid: this.sid } };
      if (kind === 'start') this.trigger('search:start', state);
      else if (kind === 'error') { this.trigger('search:error', message, state); this.trigger('search:fail', state, state); }
      else if (kind === 'cancelled') this.trigger('search:cancelled', state);
      else {
        this.trigger('search:progress', state, state);
        if (this.done) {
          this.trigger('search:done', state, state);
          for (const m of this.models) this.fetch(m);
        }
      }
    },
    changed() {},
    cancel() {},
    pause() {}, unpause() {}, finalize() {},
    replaceTokens(t) { return t?.tokenSafe ? fill(t.value) : present(t) ? (this.live ? fill(String(t), this.space) : String(t)) : t; },
  });

  // Une recherche écrite dans le tableau : le tableau la lance, le script l'écoute.
  const BoardManager = Manager.extend({
    follow(def) {
      this.def = def;
      return this;
    },
    startSearch() { board.results.get(this.def)?.refresh(); },
    refresh() { this.startSearch(); },
    changed() { change(this.id, this.settings.changed); },
    told(kind, r) {
      Object.assign(this, { sid: r.sid, post: r.post });
      this.tell(kind, r.job ?? { doneProgress: r.progress }, r.error);
    },
  });

  // Une recherche que le script crée.
  const SearchManager = Manager.extend({
    initialize(options) {
      if (this.live) this.listenTo(tokens[this.space], 'change', () => this.plan() !== this.last && this.auto());
      if (options.autostart !== false && options.autostart !== 'false') _.defer(() => this.auto());
    },
    plan() {
      const text = this.source();
      const range = ['earliest_time', 'latest_time'].map((k) => this.replaceTokens(this.settings.get(k)) ?? '');
      return text === null || !present(text) ? null : JSON.stringify([text, ...range]);
    },
    source() { return this.replaceTokens(this.settings.get('search')); },
    auto() { if (this.settings.get('autostart') !== false && this.settings.get('autostart') !== 'false') this.startSearch(); },
    changed() { this.auto(); },
    cancel() { if (this.controller) { this.controller.abort(); this.controller = null; this.tell('cancelled'); } },
    async startSearch() {
      const plan = this.plan();
      if (!plan || stopped) return;
      this.last = plan;
      const [text, earliest, latest] = JSON.parse(plan);
      const spl = splunk.normalize(text);
      this.controller?.abort();
      const { signal } = (this.controller = new AbortController());
      const risky = spl.match(RISKY)?.[1];
      if (risky && !(await board.permit(risky, signal))) return;
      this.sid = undefined;
      this.tell('start');
      try {
        const { sid, job } = await splunk.runSearch(spl, { earliest, latest }, { signal, app: this.settings.get('app') || board.app, onProgress: (v) => this.tell('progress', { doneProgress: v }) });
        this.sid = sid;
        this.tell('done', job);
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof splunk.Unauthorized) board.onexpired(e.message);
        this.tell('error', {}, e.message);
      }
    },
  });
  SearchManager.prototype.refresh = SearchManager.prototype.startSearch;

  const PostProcessManager = SearchManager.extend({
    initialize() { this.parent()?.on('search:done', () => this.startSearch()); if (this.parent()?.done) _.defer(() => this.startSearch()); },
    parent() { return Components.get(this.settings.get('managerid')); },
    async startSearch() {
      const [up, text] = [this.parent(), this.source()];
      if (!up?.done || text === null) return;
      Object.assign(this, { sid: up.sid, post: [up.post, String(text ?? '').trim().replace(/^\|/, '')].filter(Boolean).join(' | ') });
      this.tell('done', up.state);
    },
  });
  const SavedSearchManager = SearchManager.extend({
    initialize() {
      splunk.savedSearch(this.settings.get('app') || board.app, this.settings.get('searchname')).then((s) => {
        this.settings.set({ earliest_time: s.earliest, latest_time: s.latest, search: s.query });
      }, (e) => this.tell('error', {}, e.message));
    },
  });

  // ---- Éléments affichés
  /** Réglage changé par le script : le tableau se redessine avec. */
  function change(id, changed) {
    const old = board.changes[id] ?? {};
    const next = { ...old, options: { ...old.options } };
    for (const [k, v] of Object.entries(changed)) {
      if (['title', 'search', 'earliest_time', 'latest_time'].includes(k)) next[k] = v ?? '';
      else next.options[k] = present(v) ? String(v) : undefined;
    }
    board.changes = { ...board.changes, [id]: next };
  }

  const Element = View.extend({
    constructor: function (def) {
      Object.assign(this, { def, id: def.id, name: def.id, renderers: [], cid: _.uniqueId('view') });
      this.managerid = def.search?.id || def.search?.auto;
      this.settings = new Model({ id: def.id, title: def.title, managerid: this.managerid, ...def.options });
      this.options = { ...this.settings.attributes };
      this.listenTo(this.settings, 'change', () => change(def.id, this.settings.changed));
      // Le tableau et sa partie visible sont un même objet : `tableView.table` et `tableView` se valent.
      this.table = this;
      this.viz = this;
    },
    getVisualization(f) { f(this); return $.Deferred().resolve(this).promise(); },
    getResultsModel() { return this.results ??= Components.get(this.managerid)?.data('results'); },
    addCellRenderer(r) { this.renderers = [...this.renderers, r]; this.paint(); },
    removeCellRenderer(r) { this.renderers = this.renderers.filter((x) => x !== r); this.paint(); },
    paint() { board.renderers = { ...board.renderers, [this.id]: this.renderers }; },
    render() { if (this.renderers.length) this.paint(); return this; },
    resize() { return this; },
    show() { this.$el.show(); return this; },
    hide() { this.$el.hide(); return this; },
    remove() { this.$el.remove(); return this; },
  });
  // L'élément du tableau peut être masqué, puis redessiné : on le cherche à chaque demande.
  Object.defineProperties(Element.prototype, {
    $el: { get() { return $(this.el ?? []); } },
    el: { get() { return document.getElementById(this.id) ?? undefined; } },
  });
  Element.prototype.$ = function (selector) { return this.$el.find(selector); };
  const kinds = Object.fromEntries(['table', 'single', 'chart', 'event', 'list', 'map', 'html', 'viz'].map((t) => [t, Element.extend({})]));

  const Input = Element.extend({
    val(v) {
      const key = `form.${this.def.token}`;
      if (!arguments.length) return this.def.type === 'time' ? { earliest_time: tokens.default.get(`${key}.earliest`), latest_time: tokens.default.get(`${key}.latest`) } : tokens.default.get(key);
      if (this.def.type === 'time') tokens.default.set({ [`${key}.earliest`]: edge(v?.earliest_time), [`${key}.latest`]: edge(v?.latest_time) });
      else tokens.default.set(key, v);
      return this;
    },
  });

  function bind(def) {
    const el = new (def.kind === 'input' ? Input : kinds[def.type] ?? kinds.viz)(def);
    if (def.kind === 'input') {
      const key = def.token ? `form.${def.token}` : 'form';
      tokens.default.on(def.type === 'time' ? `change:${key}.earliest change:${key}.latest` : `change:${key}`, () => el.trigger('change', el.val(), el));
      el.settings.set({ token: def.token, type: def.type }, { silent: true });
    }
    return el;
  }

  // ---- Registre
  const made = new Map();
  const register = (id, object) => { made.set(id, object); changes.trigger(`change:${id}`, Components, object); return object; };
  const changes = { ...Events };
  const Components = Object.assign(changes, {
    get: (id) => made.get(id),
    has: (id) => made.has(id),
    getInstance(id, { create } = {}) { return made.get(id) ?? (create ? register(id, new Model()) : undefined); },
    getInstances: () => [...made.values()],
    getInstanceNames: () => [...made.keys()],
    registerInstance: register,
    revokeInstance: (id) => { made.get(id)?.stopListening?.(); made.delete(id); },
  });
  const page = { app: board.app, page: board.name, locale: locale.replace('-', '_'), root: '' };
  for (const [name, m] of Object.entries(tokens)) register(name, m);
  register('env', new Model({ ...board.env }));
  register('url', new Model(Object.fromEntries(board.params)));

  const managers = new Map();
  const items = model.rows.flatMap((r) => r.panels.flatMap((p) => p.items));
  function adopt(def) {
    if (!def || managers.has(def)) return;
    const id = def.id || def.auto;
    if (!id) return;
    const m = new BoardManager({ id, search: def.query, earliest_time: def.earliest, latest_time: def.latest, app: board.app }).follow(def);
    managers.set(def, m);
    const r = board.results.get(def);
    if (r?.status === 'done') Object.assign(m, { sid: r.sid, post: r.post, done: true, job: { sid: r.sid }, state: { ...r.job, sid: r.sid } });
  }
  model.searches.forEach(adopt);
  for (const def of [...model.inputs, ...items]) adopt(def.search);
  for (const def of [...model.rows, ...model.rows.flatMap((r) => r.panels), ...model.inputs, ...items]) if (def.id) register(def.id, bind(def));

  // ---- Vue d'un script posée sur les résultats d'une recherche
  const SimpleSplunkView = View.extend({
    outputMode: 'json_rows', returnCount: 1000, offset: 0, output_mode: undefined,
    constructor: function (options = {}) {
      this.settings = new Model({ ...this.options, ...options });
      this.options = { ...this.options, ...options };
      View.call(this, options);
      if (options.id) register(options.id, this);
      if (this.settings.has('managerid')) this.bindToComponentSetting('managerid', this.onManagerChange, this);
    },
    configure() { return this; },
    bindToComponentSetting(name, f, context) {
      const id = this.settings.get(name);
      const now = Components.get(id);
      if (now) _.defer(() => !stopped && f.call(context, Components, now));
      else Components.on(`change:${id}`, f, context);
    },
    onManagerChange(all, manager) {
      this.manager = manager;
      this.resultsModel = manager.data(this.data ?? 'results', { count: this.returnCount, offset: this.offset, output_mode: this.output_mode ?? this.outputMode });
      this.listenTo(this.resultsModel, 'data', this.render);
      this.listenTo(manager, 'search:start', () => this.displayMessage('waiting'));
      this.listenTo(manager, 'search:error', (message) => this.displayMessage({ level: 'error', message }));
      this.render();
    },
    createView() { return {}; },
    formatData: (data) => data,
    updateView() {},
    displayMessage() { return this; },
    render() {
      const data = this.resultsModel?.data();
      if (!data || !this.resultsModel.hasData()) return this;
      this.viz ??= this.createView();
      if (this.viz) this.updateView(this.viz, this.formatData(data.rows ?? data.results ?? data.columns));
      return this;
    },
  });

  // ---- Cellules de tableau
  function BaseCellRenderer(...a) { this.initialize?.(...a); }
  Object.assign(BaseCellRenderer.prototype, Events, {
    initialize() {}, canRender: () => false, render() {}, teardown() {},
    setup($td, cell) { this.render($td, cell); },
  });
  BaseCellRenderer.extend = Model.extend;

  // ---- Modules que `require` donne aux scripts
  const unsupported = (name) => { throw new Error(tr('“{name}” is not supported in the scripts of a dashboard.', { name })); };
  let safe = 0;
  const mvc = {
    Components,
    getComponent: Components.get,
    tokenSafe: (text) => ({ value: text, tokenSafe: true, toString: () => fill(text) ?? '' }),
    createUniqueID: (prefix = 'view_') => `${prefix}${++safe}`,
    createService: () => unsupported('mvc.createService'),
  };
  const names = (text) => [...String(text ?? '').matchAll(TOKEN)].map((m) => m[1]).filter(Boolean);
  const redirect = (url, blank) => board.follow(String(url), blank ? '_blank' : '');
  const utils = {
    getPageInfo: () => ({ ...page }), getCurrentApp: () => board.app,
    replaceTokens: (text, values) => substitute(text, (k) => (values instanceof Model ? values.get(k) : values[k])).text,
    getTokenName: (text) => names(text)[0], isToken: (text) => names(text)[0]?.length + 2 === String(text).length, hasToken: (text) => names(text).length > 0, discoverReplacementTokens: names,
    redirect,
  };
  const forms = { submitForm: submit, submitTokens: submit, handleValueChange() {}, isFormReady: () => true, getFormInputs: () => model.inputs.map((i) => made.get(i.id)), onFormReady: (f) => { f?.(); return $.Deferred().resolve().promise(); } };
  const util = {
    getCurrentApp: () => board.app, getCurrentView: () => board.name, getPath: (p) => p, make_url: (...parts) => `/${page.locale.replace('_', '-')}/${parts.join('/').replace(/^\/+/, '')}`,
    redirect_to: (url) => redirect(url), getConfigValue: (key, other) => window.$C[key] ?? other,
    normalizeBoolean: (v) => (/^(1|t|true|y|yes|on)$/i.test(v) ? true : /^(0|f|false|n|no|off|)$/i.test(v) ? false : v),
    escapeHtml: _.escape, isInt: (v) => Number.isInteger(Number(v)), addLeadingSearchCommand: splunk.normalize,
  };
  const controller = { onReady: (f) => { f?.(); return $.Deferred().resolve().promise(); }, model: new Model(), collection: {} };
  // Dessiner ses propres composants Splunk n'est pas possible ; reste ce que l'on en dérive.
  const TableView = Object.assign(function () { unsupported('TableView'); }, { BaseCellRenderer });
  const element = (type) => [`splunkjs/mvc/simplexml/element/${type}`, kinds[type] ?? kinds.viz];
  const modules = {
    jquery: $, underscore: _, backbone: Backbone,
    'splunkjs/mvc': mvc, 'splunkjs/mvc/mvc': mvc, 'splunkjs/mvc/components': Components, 'splunkjs/mvc/utils': utils,
    'splunkjs/mvc/tokenutils': { ...utils, getTokenNames: names }, 'splunkjs/mvc/tokensafestring': mvc.tokenSafe,
    'splunkjs/mvc/searchmanager': SearchManager, 'splunkjs/mvc/postprocessmanager': PostProcessManager, 'splunkjs/mvc/savedsearchmanager': SavedSearchManager,
    'splunkjs/mvc/simplesplunkview': SimpleSplunkView, 'splunkjs/mvc/tableview': TableView,
    'views/shared/results_table/renderers/BaseCellRenderer': BaseCellRenderer,
    'splunkjs/mvc/simpleform/formutils': forms, 'splunkjs/mvc/simplexml/controller': controller, 'splunkjs/mvc/simplexml': controller,
    ...Object.fromEntries(['table', 'single', 'chart', 'event', 'list', 'map', 'html'].map(element)),
    'splunk.util': util,
  };

  let stopped = false;
  return {
    modules, mvc, pull,
    globals: { $C: { USERNAME: board.user, LOCALE: page.locale, APP: board.app, MRSPARKLE_ROOT_PATH: '' }, Splunk: { util } },
    /** Étape d'une recherche du tableau : start, progress, done ou error. */
    search(def, kind, result) { adopt(def); managers.get(def)?.told(kind, result); },
    /** Vrai si le script a pris le clic à son compte. */
    click(id, type, data, field) {
      const el = made.get(id);
      let taken = false;
      const event = { type: 'click', name: field, field, data: { ...data }, preventDefault() { taken = true; }, isDefaultPrevented: () => taken, drilldown() {} };
      for (const kind of ['click', ...(type === 'table' ? ['click:cell', 'click:row'] : [`click:${type}`]), 'drilldown']) el?.trigger(kind, event, el);
      return taken;
    },
    rendered(id) { made.get(id)?.trigger('rendered', made.get(id)); },
    stop() {
      stopped = true;
      for (const m of made.values()) {
        m.controller?.abort();
        m.stopListening?.();
        m.off?.();
      }
    },
  };
}
