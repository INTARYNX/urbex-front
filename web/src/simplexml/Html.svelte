<script>
  import { untrack } from 'svelte';
  import { useBoard } from './board.svelte.js';
  import { localUrl, localUrls } from './style.js';
  import { substitute } from './tokens.js';

  // `base`: address of the file the page comes from, for its images.
  let { source, base } = $props();
  const board = useBoard();

  // A dashboard often comes from elsewhere: no script, no form, no external resource.
  // Its <style> are applied with those of the dashboard (View.svelte).
  const FORBIDDEN = 'script, style, iframe, object, embed, link, meta, base, form, input[type=hidden], svg script, noscript, template, frame, frameset, audio, video, source, foreignObject, animate, set, use';
  const ATTRIBUTES = /^(class|id|style|title|alt|href|target|width|height|colspan|rowspan|align|valign|border|cellpadding|cellspacing|bgcolor|color|size|role|aria-[\w-]+|data-[\w-]+|d|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|points|fill|stroke|stroke-width|transform|viewBox|xmlns|start|type|open|lang|dir)$/i;
  // Read again by the browser, hence without escaping.
  const css = (node) => localUrls(node.style.cssText, base);

  // A token that changes only rewrites the texts and attributes that cite it: scripts keep their elements.
  let writes = [];
  let content = $derived(build(source));
  $effect(() => {
    content;
    for (const w of writes) w();
  });
  /** Redoes `value()` at each change, and only sets what has really changed. */
  function keep(value, set) {
    let last;
    const w = () => { const next = value(); if (next !== last) set((last = next)); };
    writes.push(w);
    untrack(w);
  }

  // Tokens are placed in an already parsed tree: their value never becomes a tag.
  function build(source) {
    writes = [];
    const doc = new DOMParser().parseFromString(source.replace(/^<html[^>]*>|<\/html>$/g, '').replace(/<(?!br|hr|img|input|col|wbr)([a-z][\w-]*)([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');
    for (const n of doc.querySelectorAll(FORBIDDEN)) n.remove();
    const root = document.createDocumentFragment();
    for (const n of doc.body.querySelectorAll('*')) {
      if (n.tagName === 'IMG') {
        const asked = n.getAttribute('src') ?? '';
        const alt = n.getAttribute('alt') ? `[${n.getAttribute('alt')}]` : '';
        const instead = doc.createTextNode('');
        n.removeAttribute('src');
        n.after(instead);
        keep(() => localUrl(board.text(asked), base), (src) => {
          instead.data = src ? '' : alt;
          n.hidden = !src;
          if (src) n.setAttribute('src', src);
          else n.removeAttribute('src');
        });
      }
      for (const a of [...n.attributes]) {
        if (n.tagName === 'IMG' && a.name === 'src') continue;
        if (!ATTRIBUTES.test(a.name)) { n.removeAttribute(a.name); continue; }
        const url = a.name === 'href';
        const { name, value: text } = a;
        keep(() => substitute(text, (t) => board.get(t), { filter: url && !/^\$/.test(text) ? 'u' : 'n' }).text, (value) => {
          // The browser ignores spaces and control characters in "java\nscript:".
          const scheme = url && value.replace(/[\s\x00-\x1f]/g, '').match(/^([a-z][\w+.-]*):/i)?.[1];
          if (scheme && !/^https?$/i.test(scheme)) n.removeAttribute('href');
          else n.setAttribute(name, value);
          if (name === 'style') n.setAttribute('style', css(n));
        });
      }
    }
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode()); ) {
      if (!n.data.includes('$')) continue;
      const [node, text] = [n, n.data];
      keep(() => board.text(text), (value) => (node.data = value));
    }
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
