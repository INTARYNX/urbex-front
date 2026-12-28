<script>
  // Une page d'une Suite, avec les paramètres et la période de son adresse.
  import { tr } from '../i18n.js';
  import { substitute } from '../simplexml/tokens.js';
  import TimeRange from '../TimeRange.svelte';
  import Block from './Block.svelte';
  import { period } from './page.js';

  let { page, params, onexpired, onsearch } = $props();

  const get = $derived((n) => params.get(n) || undefined);
  let missing = $derived(page.names.filter((n) => !get(n)));
  let range = $derived(period(page, get));
  // Même page et mêmes paramètres : seule la période a changé.
  let place = $derived(String(new URLSearchParams([...params].filter(([k]) => k !== 'earliest' && k !== 'latest'))));

  function choose({ earliest, latest }) {
    const next = new URLSearchParams(params);
    next.set('earliest', earliest || '0');
    next.set('latest', latest || 'now');
    location.hash = String(next);
  }
</script>

{#key place}
  <div class="toolbar">
    <!-- Le titre reçoit le focus : après un lien, le clavier repart du haut de la page. -->
    <h2 class="up-title" tabindex="-1" {@attach (node) => node.focus()}>{page.title ? substitute(page.title, get).text : page.name}</h2>
    <span class="spacer"></span>
    <TimeRange value={range} onchange={choose} />
  </div>
{/key}
{#if missing.length}
  <p class="error" role="alert">{tr('Nothing was run: the address lacks {names}.', { names: missing.join(', ') })}</p>
{:else if range.error}
  <p class="error" role="alert">{range.error}</p>
{:else}
  {#key String(params)}
    {#each page.blocks as block}<Block {block} {range} {get} {onexpired} {onsearch} />{/each}
  {/key}
{/if}
