<script>
  // Un champ de la page : son choix va dans l'adresse. Une liste vient de `values` ou d'une recherche.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import Choices from './Choices.svelte';
  import { choices, EVERY } from './page.js';
  import { prepare, results } from './run.js';

  let { input, range, get, written, defaults, onchoose, onexpired } = $props();

  let found = $state.raw(null);
  let error = $state('');

  let value = $derived(get(input.name) ?? '');
  // Une liste qui dépend d'un autre champ attend qu'il soit rempli.
  let ready = $derived(input.uses.every((n) => get(n)));
  let query = $derived.by(() => {
    if (!input.query || !ready || range.error) return {};
    try { return { text: prepare(input.query, get, defaults) }; } catch (e) { return { failure: e.message }; }
  });
  // Des textes, pour ne relancer la liste que si l'un d'eux change.
  let text = $derived(query.text);
  let earliest = $derived(range.earliest);
  let latest = $derived(range.latest);

  $effect(() => {
    // Une écriture a pu changer la liste.
    void written;
    found = null;
    error = '';
    if (!text) return;
    const controller = new AbortController();
    const { signal } = controller;
    results(text, { earliest, latest }, { signal }).then((data) => { if (!signal.aborted) found = data; }, (e) => {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    });
    return () => controller.abort();
  });

  let list = $derived(choices(input, found));
  let failure = $derived(query.failure || error);
  let label = $derived(input.title || input.name);
  const named = (v) => (v === EVERY ? tr('All') : v);
</script>

<div class={['sx-input', { several: input.multiple }]}>
  {#if input.multiple}
    <span class="sx-label">{label}</span>
    <Choices {label} {list} value={[value || []].flat()} disabled={!ready} waiting={!!text && !found && !error} {named} onchange={(v) => onchoose(input, v)} />
  {:else}<label>{label}
    {#if input.values || input.query}
      <select {value} disabled={!ready} onchange={(e) => onchoose(input, e.currentTarget.value)}>
        {#if !list.some((c) => c.value === value)}<option {value}>{value ? named(value) : text && !found && !error ? tr('Loading…') : tr('Choose…')}</option>{/if}
        {#each list as c (c.value)}<option value={c.value}>{named(c.label)}</option>{/each}
      </select>
    {:else}
      <input value={value === EVERY ? '' : value} placeholder={input.default ? named(input.default) : ''} onchange={(e) => onchoose(input, e.currentTarget.value.trim())} />
    {/if}
  </label>{/if}
  {#if failure}<span class="error" role="alert" title={failure}>{tr('list unavailable')}</span>{/if}
</div>
