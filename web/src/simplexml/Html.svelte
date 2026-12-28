<script>
  import { useBoard } from './board.svelte.js';
  import { substitute } from './tokens.js';

  let { html } = $props();
  const board = useBoard();

  // Un tableau vient souvent d'ailleurs : ni script, ni formulaire, ni ressource externe.
  const FORBIDDEN = 'script, iframe, object, embed, link, meta, base, form, input[type=hidden], svg script, noscript, template, frame, frameset, audio, video, source, foreignObject, animate, set, use';
  const ATTRIBUTES = /^(class|id|style|title|alt|href|target|width|height|colspan|rowspan|align|valign|border|cellpadding|cellspacing|bgcolor|color|size|role|aria-[\w-]+|data-[\w-]+|d|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|points|fill|stroke|stroke-width|transform|viewBox|xmlns|start|type|open|lang|dir)$/i;
  const css = (s) => s.replace(/@import[^;]*;?/gi, '').replace(/(url|image-set|src|image|element|cross-fade)\s*\([^)]*\)/gi, 'none').replace(/\\/g, '');
  const BASE = `:host{display:block;contain:paint;overflow-wrap:anywhere}*{box-sizing:border-box}a{color:var(--accent);cursor:pointer}
    h1,h2,h3,h4,h5{margin:.6em 0 .3em;line-height:1.25}h1{font-size:22px}h2{font-size:18px}h3{font-size:16px}h4,h5{font-size:14px}table{border-collapse:collapse}
    td,th{padding:4px 8px;text-align:left;vertical-align:top}pre,code{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;white-space:pre-wrap}
    button,.btn{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--axis);border-radius:6px;padding:5px 10px;text-decoration:none;display:inline-block;cursor:pointer}
    .btn-primary{background:var(--accent-fill);border-color:var(--accent-fill);color:#fff}hr{border:0;border-top:1px solid var(--grid)}`;

  let content = $derived(build(html.source));

  // Les jetons sont posés dans un arbre déjà analysé : leur valeur ne devient jamais une balise.
  function build(source) {
    const doc = new DOMParser().parseFromString(source.replace(/^<html[^>]*>|<\/html>$/g, '').replace(/<(?!br|hr|img|input|col|wbr)([a-z][\w-]*)([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');
    for (const n of doc.querySelectorAll(FORBIDDEN)) n.remove();
    const root = document.createDocumentFragment();
    const styles = [...doc.querySelectorAll('style')];
    for (const s of styles) s.textContent = css(board.text(s.textContent));
    for (const n of doc.body.querySelectorAll('*')) {
      if (n.tagName === 'IMG') {
        n.replaceWith(doc.createTextNode(n.getAttribute('alt') ? `[${n.getAttribute('alt')}]` : ''));
        continue;
      }
      for (const a of [...n.attributes]) {
        if (!ATTRIBUTES.test(a.name)) { n.removeAttribute(a.name); continue; }
        const url = a.name === 'href';
        const value = substitute(a.value, (t) => board.get(t), { filter: url && !/^\$/.test(a.value) ? 'u' : 'n' }).text;
        // Le navigateur ignore espaces et caractères de contrôle dans « java\nscript: ».
        const scheme = url && value.replace(/[\s\x00-\x1f]/g, '').match(/^([a-z][\w+.-]*):/i)?.[1];
        if (scheme && !/^https?$/i.test(scheme)) n.removeAttribute('href');
        else n.setAttribute(a.name, a.name === 'style' ? css(value) : value);
      }
    }
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode()); ) if (n.parentNode.tagName !== 'STYLE' && n.data.includes('$')) n.data = board.text(n.data);
    const base = document.createElement('style');
    base.textContent = BASE;
    root.append(base, ...styles.filter((s) => !doc.body.contains(s)), ...doc.body.childNodes);
    return root;
  }

  function attach(node) {
    const shadow = node.shadowRoot ?? node.attachShadow({ mode: 'open' });
    shadow.replaceChildren(content);
    shadow.onclick = (event) => {
      const link = event.target.closest?.('a[href]');
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute('href');
      if (href.startsWith('#')) shadow.getElementById(href.slice(1))?.scrollIntoView();
      else board.follow(href, link.getAttribute('target') ?? '');
    };
  }
</script>

<div {@attach attach}></div>
