<script>
  // Texte d'une page. Les paramètres se posent ici, après l'analyse : leur valeur reste du texte.
  import { substitute } from '../simplexml/tokens.js';
  import { linkTo } from './page.js';

  let { nodes, get, say } = $props();
  const outside = (target) => (/^https?:/i.test(target) ? { target: '_blank', rel: 'noopener noreferrer' } : {});
</script>

{#snippet inline(parts)}
  {#each parts as { tag, text, target }}
    {@const shown = substitute(text, say).text}
    {#if tag === 'a'}<a href={linkTo(target, get)} {...outside(target)}>{shown}</a>
    {:else if tag}<svelte:element this={tag}>{shown}</svelte:element>
    {:else}{shown}{/if}
  {/each}
{/snippet}

{#each nodes as { tag, items }}
  <svelte:element this={tag}>
    {#each items as item}{#if tag === 'ul'}<li>{@render inline(item)}</li>{:else}{@render inline(item)}{/if}{/each}
  </svelte:element>
{/each}
