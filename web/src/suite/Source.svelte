<script>
  // Zone de texte en couleurs : le texte coloré est dessous, la vraie zone de saisie, transparente, dessus.
  import { tr } from '../i18n.js';
  import { tick } from 'svelte';
  import * as splunk from '../splunk.js';
  import Suggestions from '../Suggestions.svelte';
  import { paint, suggest } from './source.js';

  let { value = $bindable(), area = $bindable(), pages, onmove } = $props();

  let back = $state();
  let list = $state();
  let found = $state.raw(null);
  let place = $state('');
  let known = {};
  // Sans ces listes la saisie reste utilisable : l'échec est ignoré.
  splunk.metadata().then((m) => (known = m)).catch(() => {});

  let parts = $derived(paint(value));

  async function propose(asked) {
    await tick();
    onmove();
    found = area.selectionStart === area.selectionEnd ? suggest(value, area.selectionStart, known, pages, asked) : null;
    if (found) place = under(found.start);
  }

  /** Style qui pose la liste sous ce caractère, ou au-dessus s'il est en bas. */
  function under(offset) {
    const walk = document.createTreeWalker(back, NodeFilter.SHOW_TEXT);
    let node = walk.nextNode();
    while (node && offset > node.length) { offset -= node.length; node = walk.nextNode(); }
    if (!node) return '';
    const range = document.createRange();
    range.setStart(node, offset);
    const at = range.getBoundingClientRect();
    const box = back.getBoundingClientRect();
    const left = Math.max(0, Math.min(at.left - box.left, box.width - 240));
    return at.bottom - box.top > box.height * 0.6 ? `left:${left}px;top:auto;bottom:${box.bottom - at.top + 4}px` : `left:${left}px;top:${at.bottom - box.top + 4}px`;
  }

  function accept(item) {
    area.setSelectionRange(found.start, area.selectionStart);
    found = null;
    // Seule écriture que Ctrl+Z sait défaire.
    if (!document.execCommand('insertText', false, item.insert)) {
      area.setRangeText(item.insert, area.selectionStart, area.selectionEnd, 'end');
      value = area.value;
    }
    const at = area.selectionStart - (item.back ?? 0);
    area.setSelectionRange(at, at);
    if (item.back || item.insert.endsWith('=')) propose(); else found = null;
  }

  function onkeydown(event) {
    if (list.press(event)) return;
    if (event.key === ' ' && event.ctrlKey) { event.preventDefault(); propose(true); }
  }
  function onkeyup(event) {
    if (/^(Arrow(Left|Right)|Home|End|Page)/.test(event.key)) found = null;
    onmove();
  }
  function onscroll() {
    back.scrollTop = area.scrollTop;
    found = null;
  }
</script>

<div class="up-source">
  <!-- Le blanc final garde la dernière ligne vide, que <pre> oublierait. -->
  <pre bind:this={back} aria-hidden="true">{#each parts as [kind, text]}{#if kind}<span class="up-{kind}">{text}</span>{:else}{text}{/if}{/each}{' '}</pre>
  <textarea bind:this={area} bind:value spellcheck="false" autocomplete="off" autocapitalize="off" aria-label={tr('Suite source')}
    oninput={() => propose()} {onkeydown} {onkeyup} {onscroll} onclick={() => { found = null; onmove(); }} onblur={() => (found = null)}></textarea>
  <Suggestions bind:this={list} bind:found onaccept={accept} style={place} />
</div>
