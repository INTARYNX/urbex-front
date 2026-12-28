<script>
  // Une page d'une Suite, avec les paramètres et la période de son adresse.
  import { tr } from '../i18n.js';
  import { substitute } from '../simplexml/tokens.js';
  import TimeRange from '../TimeRange.svelte';
  import Block from './Block.svelte';
  import Input from './Input.svelte';
  import { choose, EVERY, period } from './page.js';

  let { page, params, onexpired, onsearch } = $props();

  const get = $derived((n) => params.get(n) || page.defaults.get(n));
  // Dans un titre ou un texte, un champ resté sur « tous » se lit en toutes lettres.
  const say = $derived((n) => (get(n) === EVERY && page.defaults.get(n) === EVERY ? tr('All') : get(n)));
  let missing = $derived(page.names.filter((n) => !get(n)));
  let range = $derived(period(page, get));
  let toFill = $derived(page.inputs.filter((i) => missing.includes(i.name)));
  // Même page et mêmes paramètres : seuls la période ou un champ ont changé.
  let place = $derived(String(new URLSearchParams([...params].filter(([k]) => k !== 'earliest' && k !== 'latest' && !page.inputs.some((i) => i.name === k)))));
  // Un bloc ne repart que si la période ou l'un de ses paramètres change.
  const state = (block) => JSON.stringify([range, ...(block.uses ?? []).map(get)]);

  function setRange({ earliest, latest }) {
    const next = new URLSearchParams(params);
    next.set('earliest', earliest || '0');
    next.set('latest', latest || 'now');
    location.hash = String(next);
  }
</script>

{#key place}
  <div class="toolbar">
    <!-- Le titre reçoit le focus : après un lien, le clavier repart du haut de la page. -->
    <h2 class="up-title" tabindex="-1" {@attach (node) => node.focus()}>{page.title ? substitute(page.title, say).text : page.name}</h2>
    <span class="spacer"></span>
    <TimeRange value={range} onchange={setRange} />
  </div>
{/key}
{#if page.inputs.length}
  {#key page}
    <div class="sx-inputs">
      {#each page.inputs as input}<Input {input} {range} {get} defaults={page.defaults} {onexpired} onchoose={(i, v) => (location.hash = choose(page, params, i, v))} />{/each}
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
    {#each page.blocks as block}{#key state(block)}<Block {block} {range} {get} {say} defaults={page.defaults} {onexpired} {onsearch} />{/key}{/each}
  {/key}
{/if}
