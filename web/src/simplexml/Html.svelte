<script>
  import { useBoard } from './board.svelte.js';
  import { localUrl, localUrls } from './style.js';
  import { substitute } from './tokens.js';

  // `base` : adresse du fichier d'où vient la page, pour ses images.
  let { source, base } = $props();
  const board = useBoard();

  // Un tableau vient souvent d'ailleurs : ni script, ni formulaire, ni ressource externe.
  // Ses <style> sont posés avec ceux du tableau (View.svelte).
  const FORBIDDEN = 'script, style, iframe, object, embed, link, meta, base, form, input[type=hidden], svg script, noscript, template, frame, frameset, audio, video, source, foreignObject, animate, set, use';
  const ATTRIBUTES = /^(class|id|style|title|alt|href|target|width|height|colspan|rowspan|align|valign|border|cellpadding|cellspacing|bgcolor|color|size|role|aria-[\w-]+|data-[\w-]+|d|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|points|fill|stroke|stroke-width|transform|viewBox|xmlns|start|type|open|lang|dir)$/i;
  // Relu par le navigateur, donc sans échappement.
  const css = (node) => localUrls(node.style.cssText, base);

  let content = $derived(build(source));

  // Les jetons sont posés dans un arbre déjà analysé : leur valeur ne devient jamais une balise.
  function build(source) {
    const doc = new DOMParser().parseFromString(source.replace(/^<html[^>]*>|<\/html>$/g, '').replace(/<(?!br|hr|img|input|col|wbr)([a-z][\w-]*)([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');
    for (const n of doc.querySelectorAll(FORBIDDEN)) n.remove();
    const root = document.createDocumentFragment();
    for (const n of doc.body.querySelectorAll('*')) {
      if (n.tagName === 'IMG') {
        const src = localUrl(board.text(n.getAttribute('src') ?? ''), base);
        if (!src) {
          n.replaceWith(doc.createTextNode(n.getAttribute('alt') ? `[${n.getAttribute('alt')}]` : ''));
          continue;
        }
        n.setAttribute('src', src);
      }
      for (const a of [...n.attributes]) {
        if (n.tagName === 'IMG' && a.name === 'src') continue;
        if (!ATTRIBUTES.test(a.name)) { n.removeAttribute(a.name); continue; }
        const url = a.name === 'href';
        const value = substitute(a.value, (t) => board.get(t), { filter: url && !/^\$/.test(a.value) ? 'u' : 'n' }).text;
        // Le navigateur ignore espaces et caractères de contrôle dans « java\nscript: ».
        const scheme = url && value.replace(/[\s\x00-\x1f]/g, '').match(/^([a-z][\w+.-]*):/i)?.[1];
        if (scheme && !/^https?$/i.test(scheme)) n.removeAttribute('href');
        else n.setAttribute(a.name, value);
        if (a.name === 'style') n.setAttribute('style', css(n));
      }
    }
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode()); ) if (n.data.includes('$')) n.data = board.text(n.data);
    root.append(...doc.body.childNodes);
    return root;
  }

  function attach(node) {
    node.replaceChildren(content);
    node.onclick = (event) => {
      const link = event.target.closest?.('a[href]');
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute('href');
      if (href.startsWith('#')) node.querySelector(`[id="${CSS.escape(href.slice(1))}"]`)?.scrollIntoView();
      else board.follow(href, link.getAttribute('target') ?? '');
    };
  }
</script>

<div class="sx-html" {@attach attach}></div>
