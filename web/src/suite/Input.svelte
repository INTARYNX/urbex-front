<script>
  // A field of the page: its choice goes into the address. A list comes from `values` or from a search.
  import { tr } from '../i18n.js';
  import Choices from './Choices.svelte';
  import { createList } from './list.svelte.js';
  import { EVERY } from './page.js';

  let { input, range, get, written, defaults, onchoose, onexpired } = $props();

  const choice = createList(() => ({ input, range, get, defaults, written }), (m) => onexpired(m));
  let value = $derived(get(input.name) ?? '');
  let label = $derived(input.title || input.name);
  const named = (v) => (v === EVERY ? tr('All') : v);
</script>

<div class={['sx-input', { several: input.multiple }]}>
  {#if input.multiple}
    <span class="sx-label">{label}</span>
    <Choices {label} list={choice.list} value={[value || []].flat()} disabled={!choice.ready} waiting={choice.waiting} {named} onchange={(v) => onchoose(input, v)} />
  {:else}<label>{label}
    {#if input.values || input.query}
      <select {value} disabled={!choice.ready} onchange={(e) => onchoose(input, e.currentTarget.value)}>
        {#if !choice.list.some((c) => c.value === value)}<option {value}>{value ? named(value) : choice.waiting ? tr('Loading…') : tr('Choose…')}</option>{/if}
        {#each choice.list as c (c.value)}<option value={c.value}>{named(c.label)}</option>{/each}
      </select>
    {:else}
      <input value={value === EVERY ? '' : value} placeholder={input.default ? named(input.default) : ''} onchange={(e) => onchoose(input, e.currentTarget.value.trim())} />
    {/if}
  </label>{/if}
  {#if choice.failure}<span class="error" role="alert" title={choice.failure}>{tr('list unavailable')}</span>{/if}
</div>
