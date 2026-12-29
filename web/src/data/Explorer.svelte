<script>
  // Explorateur : une mesure, un regroupement, des filtres ; le graphique et la recherche produite.
  import { tr } from '../i18n.js';
  import { fmt } from '../format.js';
  import AddToDashboard from '../AddToDashboard.svelte';
  import ResultTable from '../ResultTable.svelte';
  import StatsChart from '../StatsChart.svelte';
  import { term } from '../requete.js';
  import { rows } from './api.js';
  import { explore, MEASURES } from './queries.js';

  // L'adresse porte les choix : `m` mesure, `f` son champ, `by`, `time`, `n`, et `is` / `not` pour les filtres « champ=valeur ».
  let { entry, set, range, params, onparams, onsubset, onopen, onsearch } = $props();

  const LABELS = { count: tr('Number of events'), dc: tr('Distinct values of'), sum: tr('Sum of'), avg: tr('Average of'), median: tr('Median of'), min: tr('Minimum of'), max: tr('Maximum of') };

  let fields = $derived(set.fields.filter((f) => !f.hidden && f.name !== '_time'));
  let known = $derived(new Set(fields.map((f) => f.name)));
  let numbers = $derived(fields.some((f) => f.type === 'number') ? fields.filter((f) => f.type === 'number') : fields);
  let measure = $derived(MEASURES.includes(params.get('m')) ? params.get('m') : 'count');
  let choices = $derived(measure === 'dc' ? fields : numbers);
  let field = $derived(measure === 'count' ? '' : choices.some((f) => f.name === params.get('f')) ? params.get('f') : choices[0]?.name);
  let by = $derived(known.has(params.get('by')) ? params.get('by') : '');
  // Sans regroupement, la mesure se suit dans le temps ; avec, elle se compare : `time` dit le contraire.
  let time = $derived(params.get('time') === '1' || (params.get('time') !== '0' && !by));
  let limit = $derived([5, 10, 20, 50].includes(Number(params.get('n'))) ? Number(params.get('n')) : 10);
  let filters = $derived([...params].filter(([k]) => k === 'is' || k === 'not').map(([k, v]) => ({ field: v.slice(0, v.indexOf('=')), value: v.slice(v.indexOf('=') + 1), not: k === 'not' })).filter((f) => known.has(f.field)));

  let label = $derived(measure === 'count' ? tr('Events') : `${LABELS[measure]} ${fields.find((f) => f.name === field)?.title}`);
  let title = $derived(by ? tr('{measure} by {field}', { measure: label, field: fields.find((f) => f.name === by).title }) : label);
  let query = $derived(explore(entry.name, set, { measure, field, by, time, limit, filters }, { label, range }));

  let result = $state.raw(null);
  let running = $state(false);
  let error = $state('');
  let view = $state('chart');
  let adding = $state({ field: '', value: '', not: false });

  $effect(() => {
    const stop = new AbortController();
    const asked = query;
    running = true;
    error = '';
    rows(asked, range, entry.acl.app, stop.signal).then((r) => {
      result = { ...r, query: asked, ...range, kind: 'stats' };
      running = false;
    }).catch((e) => {
      if (stop.signal.aborted) return;
      running = false;
      result = null;
      error = e.message;
    });
    return () => stop.abort();
  });

  /** Change des choix ; une valeur vide les retire de l'adresse. */
  function set_(values, kept = filters) {
    const now = { m: measure, f: field, by, time, n: limit, ...values };
    onparams([
      ['explore', ''], now.m !== 'count' && ['m', now.m], now.f && ['f', now.f], now.by && ['by', now.by],
      now.time !== !now.by && ['time', now.time ? '1' : '0'], Number(now.n) !== 10 && ['n', now.n],
      ...kept.map((f) => [f.not ? 'not' : 'is', `${f.field}=${f.value}`]),
    ].filter(Boolean));
  }
  function add(event) {
    event.preventDefault();
    set_({}, [...filters, { ...adding, field: adding.field || fields[0].name }]);
    adding = { ...adding, value: '' };
  }
  const titleOf = (name) => fields.find((f) => f.name === name).title;
  const shownValue = (v) => (v === undefined || v === '' ? '–' : Number.isFinite(Number(v)) ? fmt(Number(v)) : v);
  // Une condition porte les noms simples : le sous-ensemble les lit ainsi.
  const condition = () => filters.map((f) => `${f.not ? 'NOT ' : ''}${term(/^[\w.]+$/.test(f.field) ? f.field : `"${f.field}"`, f.value)}`).join(' ');
</script>

<section class="card">
  <div class="data-ask">
    <label>{tr('Measure')} <select value={measure} onchange={(e) => set_({ m: e.currentTarget.value })}>{#each MEASURES as x (x)}<option value={x}>{LABELS[x]}</option>{/each}</select></label>
    {#if measure !== 'count'}<label>{tr('Field')} <select value={field} onchange={(e) => set_({ f: e.currentTarget.value })}>{#each choices as f (f.name)}<option value={f.name}>{f.title}</option>{/each}</select></label>{/if}
    <label>{tr('Group by')} <select value={by} onchange={(e) => set_({ by: e.currentTarget.value, time: !e.currentTarget.value || (time && !!by) })}><option value="">{tr('Nothing')}</option>{#each fields as f (f.name)}<option value={f.name}>{f.title}</option>{/each}</select></label>
    {#if by}<label>{tr('Values shown')} <select value={limit} onchange={(e) => set_({ n: e.currentTarget.value })}>{#each [5, 10, 20, 50] as n (n)}<option value={n}>{n}</option>{/each}</select></label>{/if}
    <label class="filter"><input type="checkbox" checked={time} onchange={(e) => set_({ time: e.currentTarget.checked })} /> {tr('Over time')}</label>
  </div>
  <form class="data-ask" onsubmit={add}>
    <label>{tr('Only when')} <select bind:value={adding.field}>{#each fields as f, i (f.name)}<option value={i ? f.name : ''}>{f.title}</option>{/each}</select></label>
    <select aria-label={tr('Condition')} bind:value={adding.not}><option value={false}>=</option><option value={true}>≠</option></select>
    <input aria-label={tr('Value')} placeholder={tr('value, or part*')} bind:value={adding.value} required />
    <button>{tr('Filter')}</button>
    {#each filters as f, i (i)}<button type="button" class="chip" aria-label={tr('Remove the filter {name}', { name: `${titleOf(f.field)} ${f.not ? '≠' : '='} ${f.value}` })} onclick={() => set_({}, filters.toSpliced(i, 1))}>{titleOf(f.field)} {f.not ? '≠' : '='} {f.value} ✕</button>{/each}
    {#if onsubset && filters.length}<button type="button" class="link" onclick={() => onsubset(condition())}>{tr('Save these filters as a subset')}</button>{/if}
  </form>
</section>

{#if running}<progress aria-label={tr('Loading')}></progress>{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if result}
  <div class="toolbar">
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={view === 'chart'} onclick={() => (view = 'chart')}>{tr('Chart')}</button>
      <button role="tab" aria-selected={view === 'table'} onclick={() => (view = 'table')}>{tr('Table')}</button>
    </div>
    <span class="spacer"></span>
    <button onclick={() => onsearch({ query: result.query, ...range })}>{tr('Open in Search')}</button>
    {#key result.query}<AddToDashboard search={{ ...result, title, type: by || time ? 'chart' : 'single' }} {onopen} />{/key}
  </div>
  <section class="card">
    {#if !by && !time}<p class="data-one"><strong>{shownValue(Object.values(result.rows[0] ?? {})[0])}</strong> {label}</p>
    {:else if view === 'chart'}{#if by && time}<h2>{title}</h2>{/if}<StatsChart fields={result.fields} rows={result.rows} />
    {:else}<ResultTable fields={result.fields} rows={result.rows} />{/if}
  </section>
  <details class="card"><summary>{tr('Search produced')}</summary><code>{result.query}</code></details>
{/if}
