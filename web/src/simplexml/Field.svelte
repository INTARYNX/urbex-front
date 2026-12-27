<script>
  // Un réglage du designer. `kind` : text, area, number, bool, ou un objet { valeur: libellé }.
  import { tr } from '../i18n.js';

  let { label, value = '', kind = 'text', hint = '', tokens = [], empty = tr('Default'), onset } = $props();
  let field = $state();

  // Insère le jeton choisi à la place du curseur.
  function insert(event) {
    const token = `$${event.currentTarget.value}$`;
    event.currentTarget.value = '';
    const at = field.selectionStart ?? field.value.length;
    const text = field.value.slice(0, at) + token + field.value.slice(field.selectionEnd ?? at);
    field.value = text;
    field.focus();
    field.setSelectionRange(at + token.length, at + token.length);
    onset(text);
  }
  let choices = $derived(kind === 'bool' ? { 1: tr('Yes'), 0: tr('No') } : typeof kind === 'object' ? kind : null);
  let shown = $derived(kind === 'bool' ? ({ true: '1', false: '0', t: '1', f: '0' }[value.toLowerCase()] ?? value) : value);
</script>

<div class="ed-field">
  <label>{label}
    {#if choices}
      <select value={shown} onchange={(e) => onset(e.currentTarget.value)}>
        {#if empty}<option value="">{empty}</option>{/if}
        {#each Object.entries(choices) as [v, name]}<option value={v}>{name}</option>{/each}
        {#if shown && !Object.hasOwn(choices, shown)}<option value={shown}>{shown}</option>{/if}
      </select>
    {:else if kind === 'area'}
      <textarea bind:this={field} {value} rows="3" spellcheck="false" placeholder={hint} onchange={(e) => onset(e.currentTarget.value)}></textarea>
    {:else}
      <input bind:this={field} {value} inputmode={kind === 'number' ? 'decimal' : undefined} placeholder={hint} onchange={(e) => onset(e.currentTarget.value)} />
    {/if}
  </label>
  {#if tokens.length && !choices}
    <select class="ed-token" aria-label={tr('Insert a token in {name}', { name: label })} title={tr('Insert a token')} onchange={insert}>
      <option value="">$…$</option>
      {#each tokens as t}<option>{t}</option>{/each}
    </select>
  {/if}
</div>
