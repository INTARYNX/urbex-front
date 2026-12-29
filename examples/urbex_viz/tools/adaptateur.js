// Écrit par tools/splunk.mjs : ne pas modifier ici. Montre extensions/__NOM__.html dans Splunk Web.
define(['api/SplunkVisualizationBase', 'api/SplunkVisualizationUtils'], (Base, Utils) => {
  const NOM = '__NOM__';
  const BRIDGE = __BRIDGE__;
  const PALETTES = __PALETTES__;
  const page = __PAGE__;
  // La langue est le premier mot de l'adresse, après un éventuel préfixe (root_endpoint).
  const [, root = '', locale = 'en-US'] = location.pathname.match(/^(.*?)\/([a-z]{2}-[A-Z]{2})\//) ?? [];
  const origin = location.origin + root;
  const url = `/${locale}/static/app/urbex_viz/extensions/${NOM}.html`;
  // Splunk Web garde les fichiers en mémoire, par adresse.
  let text;
  const source = () => (text ??= fetch(`${origin}${url}?_=${Math.floor(Date.now() / 60000)}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status} ${url}`)))));

  /** Couleur du panneau : celle du premier parent qui en a une. */
  function surface(node) {
    for (let n = node; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(c)) return c;
    }
    return null;
  }
  // Splunk ajoute des méthodes à ses tableaux multivalués : tels quels, postMessage les refuse.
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
    /** Le champ choisi passe en premier : il donne $click.name$. Splunk remplit $row.<fieldname>$, pas $click.value$. */
    pick(row, field) {
      // Un jeton confié remplace l'action par défaut (ouvrir la recherche), pas un <drilldown> écrit par l'auteur.
      if (this.state.options.set && !this.written()) return;
      const names = Object.keys(row).filter((f) => f !== field);
      const data = Object.fromEntries((field in row ? [field, ...names] : names).map((f) => [f, first(row[f])]));
      this.drilldown({ action: Base.FIELD_VALUE_DRILLDOWN, data });
    },
    /** Le panneau a-t-il un <drilldown> ? */
    written() {
      const id = this.el.closest('.dashboard-element')?.id;
      return !!(id && window.require('splunkjs/mvc').Components.get(id)?.settings?.get('evtmanagerid'));
    },
    /** Jeton confié par l'option `set`. Comme dans Splunk, « form.x » change aussi la saisie x. */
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
