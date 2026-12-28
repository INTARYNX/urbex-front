<script>
  import { tr } from '../i18n.js';
  import { untrack } from 'svelte';
  import { createSearch, useBoard } from './board.svelte.js';
  import Input from './Input.svelte';
  import { parsePanel } from './parse.js';
  import Self from './Panel.svelte';
  import { TYPES } from './options.js';
  import { inlineStyles } from './style.js';
  import Part from './Part.svelte';
  import Visual from './Visual.svelte';

  let { panel, load, onsearch, edit, width } = $props();
  const board = useBoard();
  untrack(() => panel.searches.forEach((s) => createSearch(board, s, { rows: 0 })));

  const waited = untrack(() => panel.ref) && found();
  if (waited) board.loading.push(waited);

  async function found() {
    const read = parsePanel(await load());
    board.styles = [...board.styles, ...inlineStyles([read])];
    return { ...read, id: panel.id };
  }
</script>

{#if panel.ref}
  {#await waited}<progress aria-label={tr('Loading')}></progress>
  {:then panel}<Self {panel} {onsearch} {width} />
  {:catch e}<section class="card"><p class="error">{tr('Panel “{name}”: {error}', { name: panel.ref, error: e.message })}</p></section>{/await}
{:else}
  {#if edit}<Part node={panel.node} name={tr('Panel')} {edit}>{@render body()}</Part>{:else}
    <!-- Un panneau masqué garde ses recherches : elles peuvent poser des jetons. -->
    <div class="dashboard-cell" id={panel.id || undefined} style:width hidden={!board.filled(panel)}>{@render body()}</div>
  {/if}
{/if}

{#snippet body()}
  <section class="card dashboard-panel" class:ed-off={edit && !board.shown(panel)} id={(edit && panel.id) || undefined}>
    {#if panel.title}<h2 class="panel-title">{board.text(panel.title)}</h2>{/if}
    <div class="sx-items panel-element-row">
      {#each panel.items as item}
        {#if edit}<Part node={item.node} name={item.kind === 'input' ? item.label || item.token : TYPES[item.type] ?? item.type} {edit} live={item.kind === 'input'}>{@render one(item)}</Part>{:else}{@render one(item)}{/if}
      {/each}
    </div>
  </section>
{/snippet}

{#snippet one(item)}
  {#if item.kind === 'input'}<Input input={item} />{:else}<Visual {item} {onsearch} editing={!!edit} />{/if}
{/snippet}
