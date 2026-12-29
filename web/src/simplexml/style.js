// CSS d'un tableau classique : `dashboard.css` de l'app, `stylesheet="…"` et les <style> des panneaux <html>.
import { readFresh } from '../fresh.js';
import { tr } from '../i18n.js';

/** Adresse d'un fichier publié par une app (`appserver/static`) ; Splunk Web et urbex la servent. */
const STATIC = '/en-US/static/app/';

/** « a.css » vient de l'app du tableau, « autre:a.css » d'une autre. */
export function staticFile(app, name) {
  const [, other, file] = name.trim().match(/^(?:([\w.-]+):)?(.*)$/s);
  return localUrl(file.replace(/^\/+/, ''), `${STATIC}${other ?? app}/`);
}

/** Adresse propre si elle désigne un fichier d'une app, `null` sinon. Une adresse relative part de `base`. */
export function localUrl(url, base = '') {
  const text = url.trim();
  // Le navigateur lit « \ » comme « / » et ignore les caractères de contrôle.
  if (/[\\\x00-\x1f]/.test(text)) return null;
  const full = text.replace(/^(\/[a-z]{2}[-_][A-Za-z]{2})?\/static\/(@[^/]+\/)?app\//, STATIC);
  if (!full.startsWith('/') && (!base || /^[a-z][\w+.-]*:/i.test(full))) return null;
  if (full.startsWith('//')) return null;
  const { pathname, search } = new URL(full, `http://x${base || '/'}`);
  return pathname.startsWith(STATIC) && !/%2f|%5c/i.test(pathname) ? pathname + search : null;
}

/** Un tableau vient souvent d'ailleurs : son CSS ne charge que des fichiers des apps ou des données jointes. */
export const localUrls = (css, base) => css
  // Une variable garde ses échappements, qui peuvent cacher une adresse.
  .replace(/--[\w-]+\s*:[^;{}]*\\[^;{}]*;?/g, '')
  .replace(/(-webkit-)?image-set\(\s*["'][^)]*\)/gi, 'none')
  .replace(/\burl\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)"']*))\s*\)/gi, (all, a, b, c) => {
    const url = a ?? b ?? c;
    if (/^(#|data:)/i.test(url)) return all;
    const local = localUrl(url, base);
    return local ? `url("${local}")` : 'none';
  });

const GLOBAL = /^@(-webkit-)?(font-face|keyframes|property)\b/;

/** « body .x », « :root » : le cadre du tableau tient lieu de page. */
export const framed = (selectors) => selectors.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/^((:root|html|body)(\.locale-en)?(?![\w.:[#-])\s*>?\s*)+/, ':scope ').trim()).join(', ');

/** Limite une feuille au cadre du tableau : elle ne change rien au reste de la page. */
export function scoped(text, base) {
  const sheet = new CSSStyleSheet();
  // Le navigateur récrit les règles : plus d'échappements ni d'accolade en trop, et @import disparaît.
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
  // Splunk garde ses fichiers un an en cache : on lui redemande si le sien a changé.
  const res = await readFresh(url).catch(() => null);
  return res?.ok && type.test(res.headers.get('content-type') ?? '') ? res.text() : null;
}

/** Feuilles d'un tableau, dans l'ordre de Splunk, et celles qui manquent. */
export async function loadStyles(app, names) {
  const files = ['dashboard.css', ...names].map((name) => ({ name, url: staticFile(app, name) }));
  const texts = await Promise.all(files.map(({ url }) => url && read(url, /^text\/css/)));
  return {
    css: files.map(({ url }, i) => (texts[i] ? scoped(texts[i], url) : '')).join('\n'),
    missing: files.filter((_, i) => i && texts[i] === null).map((f) => f.name),
  };
}

/** Contenu d'un <html src="page.html">. */
export async function loadHtml(app, name) {
  const url = staticFile(app, name);
  const text = url && (await read(url, /^text\/html/));
  if (typeof text !== 'string') throw new Error(tr('File not found in the app: {name}', { name }));
  return { source: text, styles: [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('style')].map((s) => s.textContent) };
}

/** Textes des <style> des panneaux <html>. Splunk les applique même quand le panneau est caché. */
export const inlineStyles = (panels) => panels.flatMap((p) => p.items).filter((i) => i.html)
  .flatMap((i) => [...i.node.getElementsByTagName('style')].map((s) => s.textContent));
