<script>
  import { tr } from '../i18n.js';
  import { untrack } from 'svelte';
  import { createSearch, useBoard } from './board.svelte.js';
  import Input from './Input.svelte';
  import { parsePanel } from './parse.js';
  import Self from './Panel.svelte';
  import { TYPES } from './options.js';
  import Part from './Part.svelte';
  import Visual from './Visual.svelte';

  let { panel, load, onsearch, edit } = $props();
  const board = useBoard();
  untrack(() => panel.searches.forEach((s) => createSearch(board, s, { rows: 0 })));

  // Un panneau masqué garde ses recherches : elles peuvent poser des jetons.
  let empty = $derived(!panel.title && panel.items.every((i) => !board.shown(i)));
</script>

{#if panel.ref}
  {#await load().then(parsePanel)}<progress aria-label={tr('Loading')}></progress>
  {:then found}<Self panel={found} {onsearch} />
  {:catch e}<section class="card"><p class="error">{tr('Panel “{name}”: {error}', { name: panel.ref, error: e.message })}</p></section>{/await}
{:else}
  {#if edit}<Part node={panel.node} name={tr('Panel')} {edit}>{@render body()}</Part>{:else}{@render body()}{/if}
{/if}

{#snippet body()}
  <section class="card" class:ed-off={edit && !board.shown(panel)} id={panel.id || undefined} hidden={!edit && (!board.shown(panel) || empty)}>
    {#if panel.title}<h2>{board.text(panel.title)}</h2>{/if}
    <div class="sx-items">
      {#each panel.items as item}
        {#if edit}<Part node={item.node} name={item.kind === 'input' ? item.label || item.token : TYPES[item.type] ?? item.type} {edit} live={item.kind === 'input'}>{@render one(item)}</Part>{:else}{@render one(item)}{/if}
      {/each}
    </div>
  </section>
{/snippet}

{#snippet one(item)}
  {#if item.kind === 'input'}<Input input={item} />{:else}<Visual {item} {onsearch} editing={!!edit} />{/if}
{/snippet}
