<script>
  // Un champ d'un bloc qui écrit : un texte, ou un choix. Sa valeur ne va pas dans l'adresse.
  import { tr } from '../i18n.js';
  import { createList } from './list.svelte.js';

  let { field, value = $bindable(), range, get, defaults, written, disabled, onexpired } = $props();

  const choice = createList(() => ({ input: field, range, get, defaults, written }), (m) => onexpired(m));
  // Un choix disparu de la liste relue ne s'écrit pas.
  $effect(() => {
    if (field.query && value && !choice.waiting && !choice.list.some((c) => c.value === value)) value = '';
  });
</script>

<label>{field.title || field.name}
  {#if field.values || field.query}
    <select {value} required {disabled} onchange={(e) => (value = e.currentTarget.value)}>
      <option value="">{choice.waiting ? tr('Loading…') : tr('Choose…')}</option>
      {#each choice.list as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
    </select>
    {#if choice.failure}<span class="error" role="alert" title={choice.failure}>{tr('list unavailable')}</span>{/if}
  {:else}<input bind:value required autocomplete="off" {disabled} />{/if}
</label>
