// Un module est une application qui a un menu, `data/ui/nav/default.xml` au format de Splunk : un onglet, ses pages, son accueil.
import { suiteHash } from './suite/page.js';

/** Celles-ci sont déjà des onglets du front, ou de Splunk lui-même. */
const BUILT_IN = ['search', 'launcher', 'system', 'user-prefs'];

const pageHash = (app, v) => (v.suite ? suiteHash(app, v.name) : String(new URLSearchParams({ d: `${app}/${v.name}` })));

/** Seules les adresses web : un menu vient d'une application, donc d'un inconnu. */
const webAddress = (href) => {
  try { return ['http:', 'https:'].includes(new URL(href).protocol) ? href : ''; } catch { return ''; }
};

/**
 * Lit un menu. `views` : les pages de l'application que le front sait montrer, `{ name, title, suite }` ; les autres sont omises.
 * Rend `{ home, items }`, chaque élément étant `{ label, hash }`, `{ label, href }` ou `{ label, items }` ; `null` sans aucune page.
 */
export function readNav(xml, app, views) {
  const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
  if (root?.tagName !== 'nav') return null;
  const byName = new Map(views.map((v) => [v.name, v]));
  const named = new Set([...root.querySelectorAll('view[name]')].map((n) => n.getAttribute('name')));
  const pages = [];
  let home;

  function add(view, chosen) {
    const page = { label: view.title, hash: pageHash(app, view), name: view.name };
    pages.push(page);
    if (chosen) home ??= page;
    return page;
  }

  function read(node) {
    const out = [];
    for (const n of node.children) {
      if (n.tagName === 'view' && n.hasAttribute('name')) {
        const view = byName.get(n.getAttribute('name'));
        if (view) out.push(add(view, /^(true|1)$/i.test(n.getAttribute('default') ?? '')));
      } else if (n.tagName === 'view' && n.hasAttribute('source')) {
        // `unclassified` : celles que le menu ne nomme pas ailleurs.
        const word = (n.getAttribute('match') ?? '').toLowerCase();
        const rest = views.filter((v) => (n.getAttribute('source') === 'all' || !named.has(v.name)) && v.name.toLowerCase().includes(word));
        out.push(...rest.map((v) => add(v)));
      } else if (n.tagName === 'a') {
        const href = webAddress(n.getAttribute('href'));
        const label = n.textContent.trim();
        if (href && label) out.push({ label, href });
      } else if (n.tagName === 'collection') {
        const items = read(n);
        if (items.length) out.push({ label: n.getAttribute('label') ?? '', items });
      }
    }
    return out;
  }

  const items = read(root);
  return pages.length ? { home: home ?? pages[0], items } : null;
}

/** Un sous-menu dans un sous-menu se lit à plat : `[{ label, items }]`, sans niveau de plus. */
export const flat = (items, label = '') => {
  const own = items.filter((i) => !i.items);
  return [...(own.length ? [{ label, items: own }] : []), ...items.filter((i) => i.items).flatMap((i) => flat(i.items, i.label))];
};

/** Les modules à montrer, par ordre de libellé. `navs` et `apps` : entrées de l'API ; `views` : tableaux et Suites. */
export function modulesOf(navs, apps, views) {
  const info = new Map(apps.map((e) => [e.name, e.content]));
  const out = [];
  for (const { name, acl, content } of navs) {
    const c = info.get(acl.app);
    const hidden = c && [c.disabled, c.visible === false, c.show_in_nav === false].some(Boolean);
    if (name !== 'default' || BUILT_IN.includes(acl.app) || hidden || out.some((m) => m.app === acl.app)) continue;
    // La version personnelle d'une page passe devant celle de l'application.
    const mine = views.filter((v) => v.app === acl.app).sort((a, b) => !!b.mine - !!a.mine);
    const nav = readNav(content['eai:data'], acl.app, mine.filter((v, i) => mine.findIndex((w) => w.name === v.name) === i));
    if (nav) out.push({ app: acl.app, label: c?.label || acl.app, ...nav });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}
