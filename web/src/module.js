// A module is an application that has a menu, `data/ui/nav/default.xml` in Splunk's format: a tab, its pages, its home.
import { suiteHash } from './suite/page.js';

/** These are already tabs of the front, or of Splunk itself. */
const BUILT_IN = ['search', 'launcher', 'system', 'user-prefs'];

const pageHash = (app, v) => (v.suite ? suiteHash(app, v.name) : String(new URLSearchParams({ d: `${app}/${v.name}` })));

/** Web addresses only: a menu comes from an application, hence from a stranger. */
const webAddress = (href) => {
  try { return ['http:', 'https:'].includes(new URL(href).protocol) ? href : ''; } catch { return ''; }
};

/**
 * Reads a menu. `views`: the pages of the application the front can show, `{ name, title, suite }`; the others are left out.
 * Returns `{ home, items }`, each item being `{ label, hash }`, `{ label, href }` or `{ label, items }`; `null` without any page.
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
        // `unclassified`: those the menu does not name elsewhere.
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

/** A submenu in a submenu is read flat: `[{ label, items }]`, without one more level. */
export const flat = (items, label = '') => {
  const own = items.filter((i) => !i.items);
  return [...(own.length ? [{ label, items: own }] : []), ...items.filter((i) => i.items).flatMap((i) => flat(i.items, i.label))];
};

/** The modules to show, in label order. `navs` and `apps`: API entries; `views`: dashboards and Suites. */
export function modulesOf(navs, apps, views) {
  const info = new Map(apps.map((e) => [e.name, e.content]));
  const out = [];
  for (const { name, acl, content } of navs) {
    const c = info.get(acl.app);
    const hidden = c && [c.disabled, c.visible === false, c.show_in_nav === false].some(Boolean);
    if (name !== 'default' || BUILT_IN.includes(acl.app) || hidden || out.some((m) => m.app === acl.app)) continue;
    // The personal version of a page comes before that of the application.
    const mine = views.filter((v) => v.app === acl.app).sort((a, b) => !!b.mine - !!a.mine);
    const nav = readNav(content['eai:data'], acl.app, mine.filter((v, i) => mine.findIndex((w) => w.name === v.name) === i));
    if (nav) out.push({ app: acl.app, label: c?.label || acl.app, ...nav });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}
