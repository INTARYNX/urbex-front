<script>
  import { fmtTime } from './format.js';

  let { events } = $props();
</script>

{#each events as ev}
  <details>
    <summary>
      <time>{fmtTime(ev._time)}</time>
      <code>{ev._raw}</code>
    </summary>
    <dl>
      {#each Object.entries(ev).filter(([k]) => !k.startsWith('_')) as [k, v]}
        <dt>{k}</dt><dd>{Array.isArray(v) ? v.join(', ') : v}</dd>
      {/each}
    </dl>
  </details>
{:else}
  <p class="muted">Aucun événement. Élargissez la période ou vérifiez l'index.</p>
{/each}
