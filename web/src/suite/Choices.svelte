<script>
  // Plusieurs choix d'une liste. Ils ne partent qu'à la fermeture : une seule adresse, une seule recherche.
  import { tr } from '../i18n.js';
  import { EVERY, toggle } from './page.js';

  let { label, list, value, disabled, waiting, named, onchange } = $props();

  let open = $state(false);
  let draft = $state.raw([]);
  let word = $state('');
  let box = $state();

  const nameOf = (v) => named(list.find((c) => c.value === v)?.label ?? v);
  // Un choix absent de la liste reste visible, pour pouvoir le retirer.
  let all = $derived([...list, ...value.filter((v) => !list.some((c) => c.value === v)).map((v) => ({ value: v, label: v }))]);
  let shown = $derived(all.filter((c) => named(c.label).toLowerCase().includes(word.trim().toLowerCase())));

  function show() {
    draft = value;
    word = '';
    open = true;
  }
  function close(keep = true) {
    if (!open) return;
    open = false;
    if (keep && JSON.stringify(draft) !== JSON.stringify(value)) onchange(draft);
  }
  const outside = (node) => open && node && !box.contains(node);
</script>

<svelte:window onpointerdown={(e) => outside(e.target) && close()} />

<div class="sx-multi" role="group" aria-label={label} bind:this={box} onfocusout={(e) => outside(e.relatedTarget) && close()}>
  <button type="button" class="up-choices" aria-expanded={open} aria-label="{label}: {value.map(nameOf).join(', ')}" {disabled} title={value.map(nameOf).join(', ')}
    onclick={() => (open ? close() : show())} onkeydown={(e) => e.key === 'Escape' && close(false)}>{value.map(nameOf).join(', ') || (waiting ? tr('Loading…') : tr('Choose…'))}</button>
  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="card" onkeydown={(e) => { if (e.key === 'Escape') close(false); else if (e.key === 'Enter') close(); }}>
      {#if all.length > 8}<input placeholder={tr('Filter')} aria-label={tr('Filter {name}', { name: label })} bind:value={word} />{/if}
      {#each shown.slice(0, 200) as c (c.value)}
        <label class="sx-check"><input type="checkbox" checked={draft.includes(c.value)} onchange={(e) => (draft = toggle(draft, c.value, e.currentTarget.checked))} />{named(c.label)}</label>
      {:else}
        <span class="muted">{waiting ? tr('Loading…') : tr('No results.')}</span>
      {/each}
      <button type="button" class="primary" onclick={() => close()}>{tr('Apply')}</button>
    </div>
  {/if}
</div>
