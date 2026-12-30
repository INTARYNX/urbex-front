<script>
  // Menu d'un module, au-dessus de ses pages.
  import { flat } from './module.js';

  /** `current` : nom de la page ouverte. */
  let { module, current } = $props();

  const here = (item) => item.name === current && 'page';
  const within = (item) => flat(item.items).some((g) => g.items.some((i) => i.name === current));
  let menu;

  const close = (e) => {
    for (const d of menu?.querySelectorAll('details[open]') ?? []) if (!d.contains(e.target) || e.key === 'Escape' || e.target.closest('a')) d.open = false;
  };
</script>

<svelte:window onclick={close} onkeydown={(e) => e.key === 'Escape' && close(e)} />

{#snippet entry(item)}
  {#if item.href}<a href={item.href} target="_blank" rel="noopener noreferrer">{item.label} ↗</a>
  {:else}<a href="#{item.hash}" aria-current={here(item) || undefined}>{item.label}</a>{/if}
{/snippet}

<nav class="module" aria-label={module.label} bind:this={menu}>
  {#each module.items as item, i (i)}
    {#if item.items}
      <details name="module">
        <summary class:on={within(item)}>{item.label}</summary>
        <div class="card">
          {#each flat(item.items) as group, j (j)}
            {#if group.label}<strong class="muted">{group.label}</strong>{/if}
            {#each group.items as one, k (k)}{@render entry(one)}{/each}
          {/each}
        </div>
      </details>
    {:else}{@render entry(item)}{/if}
  {/each}
</nav>
