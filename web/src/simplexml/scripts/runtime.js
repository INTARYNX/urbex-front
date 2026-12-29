// Exécute les scripts d'un tableau classique dans la page. Chargé seulement quand un tableau en a, et autorisés.
import { readFresh } from '../../fresh.js';
import Backbone from 'backbone';
import $ from 'jquery';
import loaderUrl from 'requirejs/require.js?url';
import _ from 'underscore';
import { tr } from '../../i18n.js';
import { localUrl, scoped } from '../style.js';
import { appOf, readScript } from './access.js';
import { createMvc } from './mvc.js';
import { plugins } from './plugins.js';

// Splunk a gardé une version d'Underscore où `_.template(texte, valeurs)` donne aussitôt le résultat.
const compile = _.template;
_.template = (text, data, settings) => {
  const f = compile(text, settings);
  return data ? f(data) : f;
};
// « _('texte').t() » demande une traduction à Splunk.
_.mixin({ t: String });
Backbone.$ = $;
plugins($);

// Splunk cherche ses modules ici ; `../app/x/y` mène donc aux fichiers de l'application x.
const BASE = '/en-US/static/js';

/** Nom du module d'un script : ses voisins se chargent alors par « ./voisin ». */
const moduleOf = (url) => url.replace(/^\/en-US\/static\//, '../').replace(/\.js$/, '');

const inject = (src) => new Promise((ok, fail) => {
  const s = Object.assign(document.createElement('script'), { src, onload: () => { s.remove(); ok(); }, onerror: fail });
  document.head.append(s);
});

/** Lance `files` l'un après l'autre. Rend les prises du tableau sur ses scripts, `stop()` comprise. */
export async function start({ board, model, files, allowed, report }) {
  const undo = [];
  let open = true;
  const say = (text) => open && report(text);
  const runtime = createMvc({ board, model, $, _, Backbone, report: say });

  const lend = (values) => {
    for (const [k, v] of Object.entries(values)) {
      const had = Object.getOwnPropertyDescriptor(window, k);
      window[k] = v;
      undo.push(() => (had ? Object.defineProperty(window, k, had) : delete window[k]));
    }
  };
  lend({ requirejs: undefined, require: undefined, define: undefined });
  await inject(loaderUrl);
  const { requirejs, define } = window;
  lend({ $, jQuery: $, _, splunkjs: { mvc: runtime.mvc },
    // Splunk Web ajoute cet appel, avec ses traductions, en tête de chaque script qu'il sert.
    i18n_register() {}, gettext: String, locale_name: () => runtime.globals.$C.LOCALE, ...runtime.globals });

  // Un script lit souvent son application et son tableau dans l'adresse.
  history.replaceState(null, '', `/en-US/app/${encodeURIComponent(board.app)}/${encodeURIComponent(board.name)}${location.hash}`);

  requirejs.config({ baseUrl: BASE, waitSeconds: 30 });
  for (const [name, value] of Object.entries(runtime.modules)) define(name, [], () => value);
  const ready = { load: (name, req, onload) => onload(runtime.mvc) };
  define('splunkjs/ready', [], () => ready);
  define('splunkjs/mvc/simplexml/ready', [], () => ready);

  /** Adresse d'un fichier d'une application autorisée ; sinon, une erreur qui dit pourquoi. */
  function permitted(url, name) {
    const local = localUrl(url);
    if (!local) throw new Error(tr('“{name}” is not supported in the scripts of a dashboard.', { name }));
    if (!allowed.includes(appOf(local))) throw new Error(tr('“{name}” belongs to the app “{app}”, whose scripts are not allowed.', { name, app: appOf(local) }));
    return local;
  }
  const load = requirejs.load;
  requirejs.load = async (context, name, url) => {
    try {
      const local = permitted(url, name);
      if ((await readScript(local)) === null) throw new Error(tr('File not found in the app: {name}', { name }));
      load(context, name, local);
    } catch (e) {
      context.onError(Object.assign(e, { requireType: 'scripterror', requireModules: [name] }));
    }
  };
  const text = async (url, name) => {
    const res = await readFresh(permitted(url, name));
    if (!res.ok) throw new Error(tr('File not found in the app: {name}', { name }));
    return res.text();
  };
  define('text', [], () => ({ load: (name, req, onload) => text(requirejs.toUrl(name), name).then(onload, onload.error) }));
  define('css', [], () => ({
    load(name, req, onload) {
      const url = requirejs.toUrl(/\.css$/.test(name) ? name : `${name}.css`);
      text(url, name).then((css) => { if (open) board.sheets = [...board.sheets, scoped(css, localUrl(url))]; onload(); }, onload.error);
    },
  }));

  const failed = (e) => say(e.originalError?.message ?? e.message);
  requirejs.onError = failed;
  // Une erreur dans un clic ou une minuterie du script n'arrive pas à `require`.
  const onerror = (event) => { if (/\/static\/app\//.test(event.filename)) say(event.message); };
  window.addEventListener('error', onerror);

  // Ce qu'un script ajoute au bout de la page part avec le tableau.
  const added = new Set();
  const watch = new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) added.add(n); });
  watch.observe(document.body, { childList: true });

  function stop() {
    open = false;
    runtime.stop();
    watch.disconnect();
    window.removeEventListener('error', onerror);
    for (const target of [window, document, document.body, document.documentElement]) $(target).off();
    for (const n of added) n.remove();
    document.body.classList.remove('modal-open');
    for (const f of undo.reverse()) f();
    if (/^\/en-US\/app\//.test(location.pathname)) history.replaceState(null, '', `/${location.hash}`);
  }

  // Les fichiers se suivent : `dashboard.js` règle souvent `require` pour les autres.
  async function run() {
    for (const { name, url } of files) {
      if (!open) return;
      if (!url) say(tr('File not found in the app: {name}', { name }));
      else await new Promise((next) => requirejs([moduleOf(url)], next, (e) => { failed(e); next(); }));
    }
  }
  return { ...runtime, run, stop };
}
