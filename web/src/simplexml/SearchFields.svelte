<script>
  // Recherche d'un élément, d'une saisie ou du tableau.
  import { tr } from '../i18n.js';
  import { RANGES } from '../ranges.js';
  import { make, place, remove, setAttribute, setText, sub, textAt } from './edit.js';
  import Field from './Field.svelte';

  // `bases` : identifiants des recherches communes ; `times` : saisies de période.
  let { node, change, tokens, bases = [], times = [], own = false } = $props();

  let search = $derived(own ? node : sub(node, 'search'));
  let kind = $derived(search?.getAttribute('ref') ? 'ref' : search?.getAttribute('base') ? 'base' : 'inline');
  let earliest = $derived(search ? textAt(search, 'earliest') : '');
  let latest = $derived(search ? textAt(search, 'latest') : '');
  let range = $derived.by(() => {
    if (!earliest && !latest) return '';
    const input = times.find((t) => earliest === `$${t}.earliest$` && latest === `$${t}.latest$`);
    if (input) return `$${input}`;
    return latest === 'now' && RANGES.some(([v]) => v === earliest) ? earliest : 'custom';
  });
  const edit = (f) => change(() => f(search ?? place(node, make(node, 'search'))));

  const setKind = (v) => edit((s) => {
    for (const a of ['ref', 'base']) s.removeAttribute(a);
    if (v !== 'inline') s.setAttribute(v, v === 'base' ? bases[0] ?? '' : '…');
    if (v === 'ref') setText(s, 'query', '');
    if (v === 'base') for (const t of ['earliest', 'latest']) setText(s, t, '');
  });
  const setRange = (v) => edit((s) => {
    const [from, to] = v === '' ? ['', ''] : v.startsWith('$') ? [`${v}.earliest$`, `${v}.latest$`] : v === 'custom' ? [earliest || '-24h@h', latest || '@h'] : [v, 'now'];
    setText(s, 'earliest', from);
    setText(s, 'latest', to);
  });
</script>

{#if !own}
  <Field label={tr('Search from')} empty="" value={kind} onset={setKind}
    kind={{ inline: tr('This panel'), ...(bases.length || kind === 'base' ? { base: tr('A shared search') } : {}), ref: tr('A saved report') }} />
{/if}
{#if kind === 'ref'}
  <Field label={tr('Report name')} value={search.getAttribute('ref')} onset={(v) => edit((s) => setAttribute(s, 'ref', v))} />
{:else}
  {#if kind === 'base'}<Field label={tr('Shared search')} empty="" kind={Object.fromEntries(bases.map((b) => [b, b]))} value={search.getAttribute('base')} onset={(v) => edit((s) => s.setAttribute('base', v))} />{/if}
  <Field label={kind === 'base' ? tr('Then') : tr('Search')} kind="area" value={search ? textAt(search, 'query').trim() : ''} {tokens} onset={(v) => edit((s) => setText(s, 'query', v, { keep: true }))} />
{/if}
{#if kind !== 'base'}
  <Field label={tr('Time range')} value={range} onset={setRange} empty={tr('The dashboard’s')}
    kind={{ ...Object.fromEntries(times.map((t) => [`$${t}`, tr('Input “{name}”', { name: t })])), ...Object.fromEntries(RANGES), custom: tr('Custom…') }} />
  {#if range === 'custom'}
    <Field label={tr('Start')} value={earliest} {tokens} hint="-24h@h" onset={(v) => edit((s) => setText(s, 'earliest', v))} />
    <Field label={tr('End')} value={latest} {tokens} hint="now" onset={(v) => edit((s) => setText(s, 'latest', v))} />
  {/if}
{/if}
{#if search}<Field label={tr('Refresh every')} value={textAt(search, 'refresh')} hint="30s, 5m, 1h" onset={(v) => edit((s) => setText(s, 'refresh', v))} />{/if}
