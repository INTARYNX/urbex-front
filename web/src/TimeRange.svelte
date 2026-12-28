<script>
  // Choix d'une période : préréglages, ou début et fin dans l'écriture de Splunk.
  import { tr } from './i18n.js';
  import { RANGES } from './ranges.js';

  let { value, label = '', onchange } = $props();

  let custom = $state(false);
  let preset = $derived(custom ? 'custom' : (RANGES.find(([v]) => value.latest === 'now' && v === value.earliest.replace(/@[hms]$/, ''))?.[0] ?? 'custom'));
</script>

<label>{label || tr('Time range')}
  <select value={preset} onchange={(e) => { const v = e.currentTarget.value; custom = v === 'custom'; if (!custom) onchange({ earliest: v, latest: 'now' }); }}>
    {#each RANGES as [v, l]}<option value={v}>{l}</option>{/each}
    <option value="custom">{tr('Other…')}</option>
  </select>
</label>
{#if preset === 'custom'}
  <input aria-label={tr('Start')} title="-4h@h, @d, 1767225600…" value={value.earliest} onchange={(e) => onchange({ ...value, earliest: e.currentTarget.value.trim() })} />
  <input aria-label={tr('End')} title="now, @d…" value={value.latest} onchange={(e) => onchange({ ...value, latest: e.currentTarget.value.trim() })} />
{/if}
