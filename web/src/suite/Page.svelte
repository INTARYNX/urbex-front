<script>
  // Une page d'une Suite, avec les paramètres et la période de son adresse.
  import { tr } from '../i18n.js';
  import { substitute } from '../simplexml/tokens.js';
  import TimeRange from '../TimeRange.svelte';
  import Block from './Block.svelte';
  import Input from './Input.svelte';
  import { choose, EVERY, period, reader, rows } from './page.js';

  // `onnavigate` : reçoit les adresses au lieu du navigateur ; `quiet` : ne prend pas le focus.
  let { page, params, onexpired, onsearch, onnavigate = (hash) => (location.hash = hash), quiet = false } = $props();

  const get = $derived(reader(page, params));
  // Dans un titre ou un texte, un champ resté sur « tous » se lit en toutes lettres.
  const say = $derived((n) => {
    const value = get(n);
    const every = [page.defaults.get(n)].flat().includes(EVERY);
    return Array.isArray(value) || every ? [value].flat().map((v) => (every && v === EVERY ? tr('All') : v)).join(', ') : value;
  });
  let tab = $derived(page.tabs.find((t) => t.name === params.get('tab')) ?? page.tabs[0]);
  let missing = $derived(page.names.filter((n) => !get(n)));
  let range = $derived(period(page, get));
  let toFill = $derived(page.inputs.filter((i) => missing.includes(i.name)));
  // Même page et mêmes paramètres : seuls la période, l'onglet ou un champ ont changé.
  let place = $derived(String(new URLSearchParams([...params].filter(([k]) => !['earliest', 'latest', 'tab'].includes(k) && !page.inputs.some((i) => i.name === k)))));
  // Écritures faites ici : les blocs relisent, ceux qui écrivent restent en place.
  let written = $state(0);
  // Un bloc ne repart que si sa recherche, la période ou l'un de ses paramètres change.
  const source = (block) => JSON.stringify([block.type, block.query, ...(block.type === 'write' ? [] : [range, written]), ...(block.uses ?? []).map(get)]);

  function tabHash(name) {
    const next = new URLSearchParams(params);
    next.set('tab', name);
    return `#${next}`;
  }
  function setRange({ earliest, latest }) {
    const next = new URLSearchParams(params);
    next.set('earliest', earliest || '0');
    next.set('latest', latest || 'now');
    onnavigate(String(next));
  }
</script>

{#snippet stack(blocks)}
  <!-- Une seule liste : un bloc qui change de ligne ne relance pas sa recherche. -->
  <div class="up-blocks">
    {#each rows(blocks).flatMap((row) => row.map((block, i) => ({ block, first: !i }))) as { block, first }}
      {#if first}<div class="up-break"></div>{/if}
      <div class="up-block" class:up-single={block.type === 'single' && !block.width} style:--span={block.width}>{@render one(block)}</div>
    {/each}
  </div>
{/snippet}
{#snippet one(block)}
  {#key source(block)}<Block {block} {range} {get} {say} defaults={page.defaults} {onexpired} {onsearch} {written} onwritten={() => written++}
    onset={(name, value) => { const input = page.inputs.find((i) => i.name === name); onnavigate(choose(page, params, input, input.multiple ? (value ?? '').split(',') : value ?? '')); }} />{/key}
{/snippet}

{#key place}
  <div class="toolbar">
    <!-- Le titre reçoit le focus : après un lien, le clavier repart du haut de la page. -->
    <h2 class="up-title" tabindex="-1" {@attach (node) => { if (!quiet) node.focus(); }}>{page.title ? substitute(page.title, say).text : page.name}</h2>
    <span class="spacer"></span>
    <TimeRange value={range} onchange={setRange} />
  </div>
{/key}
{#if page.inputs.length}
  {#key page.name}
    <div class="sx-inputs">
      {#each page.inputs as input}<Input {input} {range} {get} {written} defaults={page.defaults} {onexpired} onchoose={(i, v) => onnavigate(choose(page, params, i, v))} />{/each}
    </div>
  {/key}
{/if}
{#if missing.length && missing.length === toFill.length}
  <p class="muted" role="status">{tr('To fill in: {names}.', { names: toFill.map((i) => i.title || i.name).join(', ') })}</p>
{:else if missing.length}
  <p class="error" role="alert">{tr('Nothing was run: the address lacks {names}.', { names: missing.filter((n) => !toFill.some((i) => i.name === n)).join(', ') })}</p>
{:else if range.error}
  <p class="error" role="alert">{range.error}</p>
{:else}
  {#key place}
    {@render stack(page.blocks)}
    {#if tab}
      <nav class="up-tabs" aria-label={tr('Tabs')}>
        {#each page.tabs as t (t.name)}<a href={tabHash(t.name)} aria-current={t === tab ? 'page' : undefined}>{substitute(t.title, say).text}</a>{/each}
      </nav>
      <!-- Seul l'onglet ouvert lance ses recherches. -->
      {#key tab.name}{@render stack(tab.blocks)}{/key}
    {/if}
  {/key}
{/if}
