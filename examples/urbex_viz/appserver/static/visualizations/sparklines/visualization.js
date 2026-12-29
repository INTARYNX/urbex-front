// Écrit par tools/splunk.mjs depuis tools/adaptateur.js : ne pas modifier ici. Montre extensions/sparklines.html dans Splunk Web.
define(['api/SplunkVisualizationBase', 'api/SplunkVisualizationUtils'], (Base, Utils) => {
  const NOM = 'sparklines';
  const BRIDGE = "// Tourne dans le cadre isolé, avant le code de l'extension : le seul lien entre elle et la page.\n(() => {\n  const root = document.documentElement;\n  const send = (message) => parent.postMessage(message, '*');\n  const text = (e) => String(e?.message ?? e);\n  // La politique du cadre ne couvre pas WebRTC dans tous les navigateurs.\n  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) delete window[k];\n\n  let draw;\n  let state;\n  let width;\n  function run() {\n    if (!draw || !state) return;\n    width = innerWidth;\n    try {\n      const done = draw(state);\n      if (done?.catch) done.catch((e) => send({ kind: 'error', text: text(e) }));\n    } catch (e) {\n      send({ kind: 'error', text: text(e) });\n    }\n  }\n\n  addEventListener('message', (event) => {\n    if (event.source !== parent || !event.data?.state) return;\n    state = event.data.state;\n    for (const [k, v] of Object.entries(state.theme.colors)) root.style.setProperty(`--${k}`, v);\n    run();\n  });\n  addEventListener('error', (event) => {\n    const { target } = event;\n    // Un redessin remis à l'image suivante, pas une panne.\n    if (/^ResizeObserver loop/.test(event.message)) return;\n    send({ kind: 'error', text: target === window ? event.message : `${target.src || target.href || target.tagName}` });\n  }, true);\n  addEventListener('unhandledrejection', (event) => send({ kind: 'error', text: text(event.reason) }));\n  addEventListener('securitypolicyviolation', (event) => send({ kind: 'blocked', text: `${event.blockedURI} (${event.effectiveDirective})` }));\n\n  addEventListener('load', () => {\n    if (!draw) send({ kind: 'silent' });\n    new ResizeObserver(() => {\n      send({ kind: 'height', value: Math.ceil(document.body.getBoundingClientRect().height) });\n      if (innerWidth !== width) run();\n    }).observe(document.body);\n  });\n\n  window.urbex = Object.freeze({\n    /** `f` dessine ; elle est rappelée à chaque nouveau résultat, thème ou largeur. */\n    render(f) {\n      draw = f;\n      send({ kind: 'ready' });\n      run();\n    },\n    /** La personne a choisi une ligne, et peut-être un de ses champs. */\n    click: (row, field) => send({ kind: 'click', row: { ...row }, field }),\n    /** Change un jeton que l'auteur du tableau a confié à l'extension. */\n    set: (name, value) => send({ kind: 'set', name, value }),\n  });\n})();\n";
  const PALETTES = {"light":{"page":"#f9f9f9","surface":"#ffffff","ink":"#191919","ink-soft":"#666666","grid":"#e7e7e7","axis":"#c2c2c2","accent":"#008080","critical":"#dc3c3d","series-1":"#257de0","series-2":"#f47230","series-3":"#00b894","series-4":"#f2a600","series-5":"#ee7fac","series-6":"#008a17","series-7":"#6a4ce2","series-8":"#ec4647"},"dark":{"page":"#0b0b0b","surface":"#191919","ink":"#efefef","ink-soft":"#9c9c9c","grid":"#303030","axis":"#474747","accent":"#2fb3b3","critical":"#dc3c3d","series-1":"#338ced","series-2":"#e76624","series-3":"#00a888","series-4":"#d28e05","series-5":"#e24d8b","series-6":"#0aac23","series-7":"#9887ef","series-8":"#eb6263"}};
  const page = function page(source, { url, origin, bridge, colors, lang = 'en' }) {
  const base = origin + url.replace(/[^/]*$/, '');
  const app = origin + url.split('/').slice(0, 5).join('/') + '/';
  const policy = [
    "default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' ${app}`, `style-src 'unsafe-inline' ${app}`, `img-src data: blob: ${app}`,
    `font-src data: ${app}`, `media-src data: blob: ${app}`, 'worker-src blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "webrtc 'block'",
  ].join('; ');
  const vars = Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';');
  // La politique et le pont passent avant l'extension, dont les propres <html> et <head> sont ignorés.
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><base href="${base}"><meta http-equiv="Content-Security-Policy" content="${policy}">`
    + `<style>:root{color-scheme:light dark;${vars}}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif}button,select,input{font:inherit}</style>`
    // Splunk Web fait commencer chaque fichier .js d'une application par un appel à `i18n_register`.
    + `<script>window.i18n_register=()=>{};</script><script>${bridge}</script></head><body>${source}`;
};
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
