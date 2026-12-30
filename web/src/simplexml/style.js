// CSS of a classic dashboard: the app's `dashboard.css`, `stylesheet="…"` and the <style> of <html> panels.
import { readFresh } from '../fresh.js';
import { tr } from '../i18n.js';

/** Address of a file published by an app (`appserver/static`); Splunk Web and urbex serve it. */
const STATIC = '/en-US/static/app/';

/** "a.css" comes from the app of the dashboard, "other:a.css" from another one. */
export function staticFile(app, name) {
  const [, other, file] = name.trim().match(/^(?:([\w.-]+):)?(.*)$/s);
  return localUrl(file.replace(/^\/+/, ''), `${STATIC}${other ?? app}/`);
}

/** Clean address if it designates a file of an app, `null` otherwise. A relative address starts from `base`. */
export function localUrl(url, base = '') {
  const text = url.trim();
  // The browser reads "\" like "/" and ignores control characters.
  if (/[\\\x00-\x1f]/.test(text)) return null;
  const full = text.replace(/^(\/[a-z]{2}[-_][A-Za-z]{2})?\/static\/(@[^/]+\/)?app\//, STATIC);
  if (!full.startsWith('/') && (!base || /^[a-z][\w+.-]*:/i.test(full))) return null;
  if (full.startsWith('//')) return null;
  const { pathname, search } = new URL(full, `http://x${base || '/'}`);
  return pathname.startsWith(STATIC) && !/%2f|%5c/i.test(pathname) ? pathname + search : null;
}

/** A dashboard often comes from elsewhere: its CSS only loads files of the apps or embedded data. */
export const localUrls = (css, base) => css
  // A variable keeps its escapes, which may hide an address.
  .replace(/--[\w-]+\s*:[^;{}]*\\[^;{}]*;?/g, '')
  .replace(/(-webkit-)?image-set\(\s*["'][^)]*\)/gi, 'none')
  .replace(/\burl\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)"']*))\s*\)/gi, (all, a, b, c) => {
    const url = a ?? b ?? c;
    if (/^(#|data:)/i.test(url)) return all;
    const local = localUrl(url, base);
    return local ? `url("${local}")` : 'none';
  });

const GLOBAL = /^@(-webkit-)?(font-face|keyframes|property)\b/;

/** "body .x", ":root": the frame of the dashboard stands for the page. */
export const framed = (selectors) => selectors.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/^((:root|html|body)(\.locale-en)?(?![\w.:[#-])\s*>?\s*)+/, ':scope ').trim()).join(', ');

/** Limits a stylesheet to the frame of the dashboard: it changes nothing in the rest of the page. */
export function scoped(text, base) {
  const sheet = new CSSStyleSheet();
  // The browser rewrites the rules: no more escapes nor extra braces, and @import disappears.
  sheet.replaceSync(text);
  const page = (rules) => {
    for (const r of rules) {
      if (r.selectorText) r.selectorText = framed(r.selectorText);
      else if (r.cssRules && !GLOBAL.test(r.cssText)) page(r.cssRules);
    }
  };
  page(sheet.cssRules);
  const rules = [...sheet.cssRules].map((r) => r.cssText);
  const outside = rules.filter((r) => GLOBAL.test(r));
  const inside = rules.filter((r) => !GLOBAL.test(r)).join('\n');
  return localUrls(`${outside.join('\n')}\n@scope (.sx-frame) {\n${inside}\n}`, base);
}

async function read(url, type) {
  // Splunk keeps its files a year in cache: ask it again whether its own has changed.
  const res = await readFresh(url).catch(() => null);
  return res?.ok && type.test(res.headers.get('content-type') ?? '') ? res.text() : null;
}

/** Stylesheets of a dashboard, in Splunk's order, and those that are missing. */
export async function loadStyles(app, names) {
  const files = ['dashboard.css', ...names].map((name) => ({ name, url: staticFile(app, name) }));
  const texts = await Promise.all(files.map(({ url }) => url && read(url, /^text\/css/)));
  return {
    css: files.map(({ url }, i) => (texts[i] ? scoped(texts[i], url) : '')).join('\n'),
    missing: files.filter((_, i) => i && texts[i] === null).map((f) => f.name),
  };
}

/** Content of a <html src="page.html">. */
export async function loadHtml(app, name) {
  const url = staticFile(app, name);
  const text = url && (await read(url, /^text\/html/));
  if (typeof text !== 'string') throw new Error(tr('File not found in the app: {name}', { name }));
  return { source: text, styles: [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('style')].map((s) => s.textContent) };
}

/** Texts of the <style> of <html> panels. Splunk applies them even when the panel is hidden. */
export const inlineStyles = (panels) => panels.flatMap((p) => p.items).filter((i) => i.html)
  .flatMap((i) => [...i.node.getElementsByTagName('style')].map((s) => s.textContent));
