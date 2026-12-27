<script>
  import { fmtTime } from './format.js';

  let { fields, rows } = $props();
  let columns = $derived(fields.filter((f) => !f.startsWith('_') || f === '_time'));
</script>

<div class="scroll">
  <table>
    <thead><tr>{#each columns as f}<th>{f}</th>{/each}</tr></thead>
    <tbody>
      {#each rows as row}
        <tr>{#each columns as f}<td>{f === '_time' ? fmtTime(row[f]) : [row[f]].flat().join(', ')}</td>{/each}</tr>
      {/each}
    </tbody>
  </table>
</div>
