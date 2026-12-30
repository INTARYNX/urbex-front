// Runs the scripts of a classic dashboard in the page. Only loaded when a dashboard has some, and authorized.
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

// Splunk kept a version of Underscore where `_.template(text, values)` gives the result straight away.
const compile = _.template;
_.template = (text, data, settings) => {
  const f = compile(text, settings);
  return data ? f(data) : f;
};
// "_('text').t()" asks Splunk for a translation.
_.mixin({ t: String });
Backbone.$ = $;
plugins($);

// Splunk looks for its modules here; `../app/x/y` therefore leads to the files of application x.
const BASE = '/en-US/static/js';

/** Name of a script's module: its neighbours then load with "./neighbour". */
const moduleOf = (url) => url.replace(/^\/en-US\/static\//, '../').replace(/\.js$/, '');

const inject = (src) => new Promise((ok, fail) => {
  const s = Object.assign(document.createElement('script'), { src, onload: () => { s.remove(); ok(); }, onerror: fail });
  document.head.append(s);
});

/** Launches `files` one after the other. Returns the dashboard's holds on its scripts, `stop()` included. */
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
    // Splunk Web adds this call, with its translations, at the top of each script it serves.
    i18n_register() {}, gettext: String, locale_name: () => runtime.globals.$C.LOCALE, ...runtime.globals });

  // A script often reads its application and its dashboard in the address.
  history.replaceState(null, '', `/en-US/app/${encodeURIComponent(board.app)}/${encodeURIComponent(board.name)}${location.hash}`);

  requirejs.config({ baseUrl: BASE, waitSeconds: 30 });
  for (const [name, value] of Object.entries(runtime.modules)) define(name, [], () => value);
  const ready = { load: (name, req, onload) => onload(runtime.mvc) };
  define('splunkjs/ready', [], () => ready);
  define('splunkjs/mvc/simplexml/ready', [], () => ready);

  /** Address of a file of an authorized application; otherwise, an error that says why. */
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
  // An error in a click or a timer of the script does not reach `require`.
  const onerror = (event) => { if (/\/static\/app\//.test(event.filename)) say(event.message); };
  window.addEventListener('error', onerror);

  // What a script adds at the end of the page leaves with the dashboard.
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

  // The files follow each other: `dashboard.js` often sets up `require` for the others.
  async function run() {
    for (const { name, url } of files) {
      if (!open) return;
      if (!url) say(tr('File not found in the app: {name}', { name }));
      else await new Promise((next) => requirejs([moduleOf(url)], next, (e) => { failed(e); next(); }));
    }
  }
  return { ...runtime, run, stop };
}
