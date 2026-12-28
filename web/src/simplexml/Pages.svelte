<script>
  // Passage d'une page de lignes à l'autre. `count` : lignes lues ; `total` : lignes trouvées.
  import { tr } from '../i18n.js';

  let { current, size, count, total, onpage } = $props();
</script>

{#if count > size}
  <div class="sx-pages">
    <button disabled={current === 0} onclick={() => onpage(current - 1)} aria-label={tr('Previous page')}>‹</button>
    <span class="muted">{tr('{from}–{to} of {total}', { from: current * size + 1, to: Math.min((current + 1) * size, count), total: total > count ? tr('{read} read, {found} found', { read: count, found: total }) : count })}</span>
    <button disabled={(current + 1) * size >= count} onclick={() => onpage(current + 1)} aria-label={tr('Next page')}>›</button>
  </div>
{/if}
