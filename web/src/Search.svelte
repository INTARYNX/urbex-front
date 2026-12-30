<script>
  import { tr, trn } from './i18n.js';
  import { onDestroy, untrack } from 'svelte';
  import { fmt } from './format.js';
  import { fromInput, toInput } from './zone.js';
  import * as splunk from './splunk.js';
  import { RANGES } from './ranges.js';
  import { addTerms, term } from './requete.js';
  import SearchInput from './SearchInput.svelte';
  import CreateAlert from './CreateAlert.svelte';
  import Timeline from './Timeline.svelte';
  import StatsChart from './StatsChart.svelte';
  import ResultTable from './ResultTable.svelte';
  import EventList from './EventList.svelte';
  import AddToDashboard from './AddToDashboard.svelte';
  import SaveDataset from './data/SaveDataset.svelte';
  import AddFiles from './AddFiles.svelte';

  let { request, onexpired, onhash, onopen } = $props();

  const DEMO = [
    'index=demo',
    'index=demo sourcetype=access_combined status>=500',
    'index=demo sourcetype=access_combined | timechart count by status',
    'index=demo sourcetype=demo:app | stats count avg(duration_ms) by service',
    'index=demo "Failed password" | rex "for (?<user>\\S+) from" | top limit=10 user',
    'index=podman severity=error | timechart count by host',
  ];
  const FIRST = [
    'index=*',
    'index=* | stats count by index sourcetype source',
    'index=* | timechart count by sourcetype',
    'index=_audit | stats count by action user',
  ];
  /** Les données de démonstration ne sont pas partout. */
  let demo = $state(true);
  const PAGE = 50;

  const initial = new URLSearchParams(location.hash.slice(1));

  let query = $state(initial.get('q') ?? 'index=demo');
  let range = $state(initial.get('r') ?? '-24h');
  let from = $state(initial.get('from') ?? '');
  let to = $state(initial.get('to') ?? '');

  let running = $state(false);
  let progress = $state(0);
  let error = $state('');
  let result = $state.raw(null); // { kind: 'events' | 'stats', query, earliest, latest, ... }
  let took = $derived(result && { n: fmt(result.total), time: fmt(result.duration) });
  let view = $state('table');
  let controller;

  function window_() {
    if (range !== 'custom') return { earliest: range, latest: 'now' };
    const epoch = (v, fallback) => (v ? String(fromInput(v) / 1000) : fallback);
    return { earliest: epoch(from, '0'), latest: epoch(to, 'now') };
  }

  async function search(event) {
    event?.preventDefault();
    if (!query.trim()) return;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    const time = window_();
    const text = query.trim();
    const spl = splunk.normalize(text);
    onhash(String(new URLSearchParams({ q: query, r: range, ...(range === 'custom' && { from, to }) })));
    running = true;
    progress = 0;
    error = '';
    try {
      const { sid, job } = await splunk.runSearch(spl, time, { signal, onProgress: (p) => (progress = p) });
      if (job.reportSearch) {
        const data = await splunk.getResults(sid, 1000, signal);
        result = { kind: 'stats', query: text, ...time, total: job.resultCount, duration: job.runDuration, ...data };
        view = 'chart';
      } else {
        const [events, summary, line] = await Promise.all([
          splunk.getEvents(sid, 0, PAGE, signal),
          splunk.getFieldSummary(sid, signal),
          timeline(spl, time, signal),
        ]);
        result = { kind: 'events', query: text, ...time, sid, total: job.eventCount, duration: job.runDuration, events, summary, buckets: line };
      }
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
      result = null;
    } finally {
      if (controller.signal === signal) running = false;
    }
  }

  async function timeline(spl, time, signal) {
    const { sid } = await splunk.runSearch(`${spl} | timechart bins=100 count`, time, { signal });
    const { rows } = await splunk.getResults(sid, 1000, signal);
    return rows.map((r) => {
      const start = Date.parse(r._time);
      return { start, end: start + Number(r._span) * 1000, count: Number(r.count) };
    });
  }

  function cancel() {
    controller?.abort();
    running = false;
  }

  async function more() {
    const { signal } = controller;
    try {
      const next = await splunk.getEvents(result.sid, result.events.length, PAGE, signal);
      result = { ...result, events: [...result.events, ...next] };
    } catch (e) {
      error = e.message;
    }
  }

  function zoom(start, end) {
    range = 'custom';
    from = toInput(start);
    to = toInput(end);
    search();
  }

  function addTerm(field, value) {
    query = addTerms(query, term(field, value));
    search();
  }

  async function start() {
    demo = await splunk.hasIndex('demo').catch(() => true);
    if (!demo && !initial.has('q') && query === 'index=demo') {
      query = 'index=*';
      range = '0';
    }
    search();
  }

  // Recherche demandée par un panneau de tableau de bord.
  function openRequest({ query: q, earliest, latest }) {
    query = q;
    if (latest === 'now' && RANGES.some(([v]) => v === earliest)) range = earliest;
    else {
      const absolute = (v) => (/^\d+(\.\d+)?$/.test(v) && v !== '0' ? local(v * 1000) : '');
      range = 'custom';
      from = absolute(earliest);
      to = absolute(latest);
    }
    search();
  }

  $effect(() => {
    const next = request;
    untrack(() => (next ? openRequest(next) : start()));
  });

  onDestroy(() => controller?.abort());
</script>

<form class="searchbar" onsubmit={search}>
  <SearchInput bind:value={query} summary={result?.summary} onsubmit={search} />
  <select bind:value={range} aria-label={tr('Time range')}>
    {#each RANGES as [value, label]}<option {value}>{label}</option>{/each}
    <option value="custom">{tr('Custom…')}</option>
  </select>
  {#if running}<button type="button" onclick={cancel}>{tr('Cancel')}</button>{:else}<button class="primary">{tr('Run')}</button>{/if}
  {#if range === 'custom'}
    <div class="custom">
      <label>{tr('From')} <input type="datetime-local" step="1" bind:value={from} /></label>
      <label>{tr('To')} <input type="datetime-local" step="1" bind:value={to} /></label>
    </div>
  {/if}
</form>

<div class="examples">
  <span class="muted">{tr('Examples:')}</span>
  {#each demo ? DEMO : FIRST as example}
    <button class="chip" onclick={() => { query = example; search(); }}>{example}</button>
  {/each}
</div>

<AddFiles {onexpired} inviting={!demo && result?.query === 'index=*' && result.total === 0} ondone={(query) => openRequest({ query, earliest: '0', latest: 'now' })} />

{#if running}<progress value={progress} max="1" aria-label={tr('Progress')}></progress>{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if result}
  <div class="toolbar">
    <span class="muted">{result.kind === 'events' ? trn(result.total, '{n} event in {time} s', '{n} events in {time} s', took) : trn(result.total, '{n} row in {time} s', '{n} rows in {time} s', took)}</span>
    <span class="spacer"></span>
    {#key result}
      <CreateAlert search={result} />
      <AddToDashboard search={result} {onopen} />
      <SaveDataset search={result} />
    {/key}
  </div>

  {#if result.kind === 'events'}
    <section class="card"><Timeline buckets={result.buckets} onzoom={zoom} /></section>
    <div class="split">
      <aside class="card">
        <h2>{tr('Fields')}</h2>
        {#each Object.entries(result.summary).filter(([name]) => !name.startsWith('date_') && !name.startsWith('_')) as [name, info] (name)}
          <details>
            <summary>{name} <span class="muted">{info.distinct_count}</span></summary>
            <ul>
              {#each info.modes ?? [] as mode}
                <li><button onclick={() => addTerm(name, mode.value)}><span>{mode.value}</span><span class="muted">{fmt(mode.count)}</span></button></li>
              {/each}
            </ul>
          </details>
        {/each}
      </aside>
      <section class="card events">
        <EventList events={result.events} />
        {#if result.events.length < result.total && result.events.length >= PAGE}
          <button onclick={more}>{tr('Show more')}</button>
        {/if}
      </section>
    </div>
  {:else}
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={view === 'chart'} onclick={() => (view = 'chart')}>{tr('Chart')}</button>
      <button role="tab" aria-selected={view === 'table'} onclick={() => (view = 'table')}>{tr('Table')}</button>
    </div>
    <section class="card">
      {#if view === 'chart'}
        <StatsChart fields={result.fields} rows={result.rows} />
      {:else}
        <ResultTable fields={result.fields} rows={result.rows} />
      {/if}
    </section>
    {#if result.total > result.rows.length}<p class="muted">{tr('Only the first {n} rows are loaded.', { n: fmt(result.rows.length) })}</p>{/if}
  {/if}
{/if}
