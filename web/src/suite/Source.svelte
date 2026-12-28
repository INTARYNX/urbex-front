<script>
  // Zone de texte en couleurs : le texte coloré est dessous, la vraie zone de saisie, transparente, dessus.
  import { tr } from '../i18n.js';
  import { onDestroy, tick } from 'svelte';
  import * as splunk from '../splunk.js';
  import Suggestions from '../Suggestions.svelte';
  import { results } from './run.js';
  import { paint, sampleOf, seenIn, suggest } from './source.js';

  let { value = $bindable(), area = $bindable(), pages, onmove } = $props();

  let back = $state();
  let list = $state();
  let found = $state.raw(null);
  let place = $state('');
  let known = {};
  // Sans ces listes la saisie reste utilisable : l'échec est ignoré.
  splunk.metadata().then((m) => (known = m)).catch(() => {});

  // Champs des données, par recherche d'essai. Elle part quand la frappe s'arrête, une seule à la fois.
  const samples = new Map();
  let trial;
  let wait;
  let wanted = null;
  function sample(target) {
    const key = target && `${target.earliest} ${target.search}`;
    if (key && samples.has(key)) return samples.get(key);
    if (trial?.key === key) return undefined;
    trial?.controller.abort();
    clearTimeout(wait);
    trial = undefined;
    if (!key) return undefined;
    const mine = (trial = { key, controller: new AbortController() });
    wait = setTimeout(async () => {
      const limit = setTimeout(() => mine.controller.abort(), 10000);
      try {
        const { rows } = await results(target.search, { earliest: target.earliest, latest: 'now' }, { signal: mine.controller.signal });
        samples.set(key, seenIn(rows));
      } catch {
        // Recherche incomplète, lente ou refusée : la saisie continue sans ces champs.
        if (trial === mine) samples.set(key, {});
      } finally { clearTimeout(limit); }
      if (trial !== mine) return;
      trial = undefined;
      // Le curseur n'a pas bougé et la liste n'a pas été fermée : elle se complète.
      if (wanted && wanted.value === value && wanted.at === area.selectionStart && document.activeElement === area && !list.moved()) propose(wanted.asked);
    }, 500);
    return undefined;
  }
  onDestroy(() => { trial?.controller.abort(); clearTimeout(wait); });

  let parts = $derived(paint(value));

  async function propose(asked) {
    await tick();
    onmove();
    const at = area.selectionStart;
    wanted = at === area.selectionEnd ? { value, at, asked } : null;
    found = wanted && suggest(value, at, known, pages, asked, sample(sampleOf(value, at)));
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
    found = wanted = null;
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
    if (event.key === 'Escape') wanted = null;
    if (list.press(event)) return;
    if (event.key === ' ' && event.ctrlKey) { event.preventDefault(); propose(true); }
  }
  function onkeyup(event) {
    if (/^(Arrow(Left|Right)|Home|End|Page)/.test(event.key)) found = wanted = null;
    onmove();
  }
  function onscroll() {
    back.scrollTop = area.scrollTop;
    found = wanted = null;
  }
</script>

<div class="up-source">
  <!-- Le blanc final garde la dernière ligne vide, que <pre> oublierait. -->
  <pre bind:this={back} aria-hidden="true">{#each parts as [kind, text]}{#if kind}<span class="up-{kind}">{text}</span>{:else}{text}{/if}{/each}{' '}</pre>
  <textarea bind:this={area} bind:value spellcheck="false" autocomplete="off" autocapitalize="off" aria-label={tr('Suite source')}
    oninput={() => propose()} {onkeydown} {onkeyup} {onscroll} onclick={() => { found = wanted = null; onmove(); }} onblur={() => (found = wanted = null)}></textarea>
  <Suggestions bind:this={list} bind:found onaccept={accept} style={place} />
</div>
