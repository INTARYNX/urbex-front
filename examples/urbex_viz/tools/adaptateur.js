// Written by tools/splunk.mjs: do not edit here. Shows extensions/__NOM__.html in Splunk Web.
define(['api/SplunkVisualizationBase', 'api/SplunkVisualizationUtils'], (Base, Utils) => {
  const NOM = '__NOM__';
  const BRIDGE = __BRIDGE__;
  const PALETTES = __PALETTES__;
  const page = __PAGE__;
  // The language is the first word of the address, after a possible prefix (root_endpoint).
  const [, root = '', locale = 'en-US'] = location.pathname.match(/^(.*?)\/([a-z]{2}-[A-Z]{2})\//) ?? [];
  const origin = location.origin + root;
  const url = `/${locale}/static/app/urbex_viz/extensions/${NOM}.html`;
  // Splunk Web keeps files in memory, by address.
  let text;
  const source = () => (text ??= fetch(`${origin}${url}?_=${Math.floor(Date.now() / 60000)}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status} ${url}`)))));

  /** Colour of the panel: that of the first parent that has one. */
  function surface(node) {
    for (let n = node; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(c)) return c;
    }
    return null;
  }
  // Splunk adds methods to its multivalue arrays: as they are, postMessage refuses them.
  const plain = (v) => (Array.isArray(v) ? Array.from(v) : v);
  const first = (v) => (Array.isArray(v) ? v[0] : v);

  return Base.extend({
    initialize() {
      this.el.classList.add('urbex-viz');
      this.onmessage = (event) => {
        if (!this.frame || event.source !== this.frame.contentWindow) return;
        const m = event.data ?? {};
        if (m.kind === 'ready') { this.ready = true; this.send(); }
        else if (m.kind === 'height') this.frame.style.height = `${Math.max(20, Math.min(2000, Number(m.value) || 0))}px`;
        else if (m.kind === 'error' || m.kind === 'blocked') this.fail(m.text);
        else if (m.kind === 'click') this.pick(m.row ?? {}, m.field);
        else if (m.kind === 'set' && m.name === this.state?.options.set) this.setToken(m.name, String(m.value));
      };
      addEventListener('message', this.onmessage);
    },
    getInitialDataParams: () => ({ outputMode: Base.ROW_MAJOR_OUTPUT_MODE, count: 1000 }),
    formatData(data) {
      const fields = (data.fields ?? []).map((f) => f.name ?? f);
      const rows = (data.rows ?? []).map((r) => Object.fromEntries(fields.map((f, i) => [f, plain(r[i])]).filter(([, v]) => v !== null && v !== undefined)));
      return { fields, rows };
    },
    updateView({ fields, rows }, config) {
      if (!fields) return;
      this.el.querySelector('p')?.remove();
      const prefix = this.getPropertyNamespaceInfo().propertyNamespace;
      const options = Object.fromEntries(Object.entries(config).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
      const dark = Utils.getCurrentTheme?.() === 'dark';
      const colors = { ...PALETTES[dark ? 'dark' : 'light'] };
      colors.surface = surface(this.el) ?? colors.surface;
      this.state = { fields, rows, options, tokens: options.set ? { [options.set]: '' } : {}, theme: { dark, colors }, locale, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
      if (this.frame) return this.send();
      this.frame = document.createElement('iframe');
      this.frame.sandbox = 'allow-scripts';
      this.frame.referrerPolicy = 'no-referrer';
      this.frame.title = NOM;
      this.el.replaceChildren(this.frame);
      source().then((html) => { this.frame.srcdoc = page(html, { url, origin, bridge: BRIDGE, colors, lang: locale.slice(0, 2) }); }).catch((e) => this.fail(e.message));
    },
    send() {
      if (this.ready && this.state) this.frame.contentWindow.postMessage({ state: this.state }, '*');
    },
    fail(message) {
      const p = this.el.querySelector('p') ?? this.el.insertBefore(document.createElement('p'), this.el.firstChild);
      p.textContent = `${NOM} : ${message}`;
    },
    /** The chosen field comes first: it gives $click.name$. Splunk fills $row.<fieldname>$, not $click.value$. */
    pick(row, field) {
      // An entrusted token replaces the default action (opening the search), not a <drilldown> written by the author.
      if (this.state.options.set && !this.written()) return;
      const names = Object.keys(row).filter((f) => f !== field);
      const data = Object.fromEntries((field in row ? [field, ...names] : names).map((f) => [f, first(row[f])]));
      this.drilldown({ action: Base.FIELD_VALUE_DRILLDOWN, data });
    },
    /** Does the panel have a <drilldown>? */
    written() {
      const id = this.el.closest('.dashboard-element')?.id;
      return !!(id && window.require('splunkjs/mvc').Components.get(id)?.settings?.get('evtmanagerid'));
    },
    /** Token entrusted by the `set` option. As in Splunk, "form.x" also changes input x. */
    setToken(name, value) {
      window.require(['splunkjs/mvc'], (mvc) => {
        for (const space of ['default', 'submitted']) mvc.Components.get(space)?.set({ [name]: value, [name.replace(/^form\./, '')]: value });
      });
    },
    remove(...args) {
      removeEventListener('message', this.onmessage);
      return Base.prototype.remove.apply(this, args);
    },
  });
});
