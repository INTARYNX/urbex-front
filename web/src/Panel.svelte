<script>
  import * as splunk from './splunk.js';
  import { addTerms } from './requete.js';
  import { fmt } from './format.js';
  import StatsChart from './StatsChart.svelte';
  import ResultTable from './ResultTable.svelte';
  import EventList from './EventList.svelte';

  let { panel, terms = '', earliest, latest, tick, onexpired } = $props();

  let data = $state.raw(null);
  let loading = $state(true);
  let error = $state('');

  // Dérivés : renommer ou élargir un panneau ne relance pas la recherche.
  let query = $derived(addTerms(panel.query, terms));
  let from = $derived(earliest || panel.earliest);
  let to = $derived(earliest ? latest : panel.latest);

  $effect(() => {
    tick;
    const controller = new AbortController();
    load(splunk.normalize(query), { earliest: from, latest: to }, controller.signal);
    return () => controller.abort();
  });

  async function load(spl, time, signal) {
    loading = true;
    try {
      const { sid, job } = await splunk.runSearch(spl, time, { signal });
      const next = job.reportSearch
        ? { kind: 'stats', ...(await splunk.getResults(sid, 1000, signal)) }
        : { kind: 'events', events: await splunk.getEvents(sid, 0, 10, signal), total: job.eventCount };
      if (signal.aborted) return;
      data = next;
      error = '';
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      error = e.message;
      data = null;
    }
    loading = false;
  }

  // Valeur unique : première colonne numérique de la première ligne.
  let single = $derived.by(() => {
    if (data?.kind === 'events') return { label: 'événements', value: data.total };
    const row = data?.rows[0];
    const label = row && data.fields.find((f) => !f.startsWith('_') && Number.isFinite(Number(row[f])));
    return label ? { label, value: Number(row[label]) } : null;
  });
</script>

{#if loading}<progress aria-label="Chargement"></progress>{/if}
{#if error}
  <p class="error" role="alert">{error}</p>
{:else if data}
  {#if panel.type === 'single'}
    {#if single}<p class="single"><strong>{fmt(single.value)}</strong><span class="muted">{single.label}</span></p>
    {:else}<p class="muted">Aucune valeur.</p>{/if}
  {:else if data.kind === 'events'}
    <div class="events scroll"><EventList events={data.events} /></div>
  {:else if panel.type === 'chart'}
    <StatsChart fields={data.fields} rows={data.rows} />
  {:else}
    <ResultTable fields={data.fields} rows={data.rows} />
  {/if}
{/if}
