<script>
  import { tr } from '../i18n.js';
  import { untrack } from 'svelte';
  import EventList from '../EventList.svelte';
  import Extension from '../extension/Extension.svelte';
  import Chart from './Chart.svelte';
  import Html from './Html.svelte';
  import MapView from './Map.svelte';
  import Single from './Single.svelte';
  import Table from './Table.svelte';
  import { createSearch, useBoard } from './board.svelte.js';
  import { drill } from './drill.js';
  import { loadHtml, staticFile } from './style.js';
  import { clickContext, isNumber, on } from './format.js';
  import { names } from './tokens.js';

  let { item, onsearch, editing = false } = $props();
  const board = useBoard();
  const def = untrack(() => item);
  const { type } = def;

  const count = Number(def.options.count) || 10;
  const search = createSearch(board, def.search, { events: type === 'event' || type === 'list' ? Math.min(100, count) : 0, rows: type === 'table' ? 5000 : 1000 });

  // An option whose token is missing takes its default value.
  const changed = $derived(board.changes[def.id] ?? {});
  const title = $derived(changed.title ?? def.title);
  let options = $derived(Object.fromEntries(Object.entries({ ...def.options, ...changed.options }).filter(([, v]) => v !== undefined).map(([k, v]) => [k, board.resolve(v)]).filter(([, r]) => !r.missing.length).map(([k, r]) => [k, r.text])));
  let height = $derived(Number.parseInt(options.height ?? options['charting.height']) || undefined);

  // `trellis`: one small chart per value of the field, or per measure.
  let parts = $derived.by(() => {
    const data = search.data;
    if (!data || !on(options['trellis.enabled']) || !['chart', 'single'].includes(type)) return null;
    const field = options['trellis.splitBy'];
    if (field && data.fields.includes(field)) {
      const fields = data.fields.filter((f) => f !== field);
      return [...new Set(data.rows.map((r) => r[field]))].slice(0, 60).map((v) => ({ name: v, field, data: { fields, rows: data.rows.filter((r) => r[field] === v) } }));
    }
    const first = data.fields[0];
    return data.fields.slice(1).filter((f) => !f.startsWith('_')).slice(0, 60).map((f) => ({ name: f, field, data: { fields: [first, f], rows: data.rows } }));
  });
  // The same scale everywhere, unless asked otherwise.
  let shared = $derived.by(() => {
    if (!parts || type !== 'chart' || !on(options['trellis.scales.shared'], true)) return null;
    const all = parts.flatMap((p) => p.data.rows.flatMap((r) => p.data.fields.slice(1).map((f) => r[f]))).filter(isNumber).map(Number);
    return { min: Math.min(0, ...all), max: Math.max(0, ...all) };
  });
  const size = $derived({ small: 180, medium: 260, large: 400 }[options['trellis.size']] ?? 260);

  // Without <drilldown>, a click opens the events the value comes from. A single value asks for it with `drilldown=all`.
  const acts = def.drilldown.length > 0;
  let asked = $derived((type === 'chart' ? options['charting.drilldown'] : undefined) ?? options.drilldown ?? (type === 'single' ? 'none' : 'all'));
  let clickable = $derived(asked !== 'none' && (acts || (type !== 'map' && !!search.query)));
  const inPart = (p) => clickable && ((click, fields) => select({ ...click, trellis: { name: p.field ?? '', value: p.name } }, fields));

  function select(click, fields) {
    // The slice goes up to the next one when the search does not say its duration.
    let [from, to] = search.range;
    let bucket = click.span;
    if (bucket && Number(bucket[1]) <= Number(bucket[0])) {
      const next = search.data.rows.map((r) => Date.parse(r._time) / 1000).filter((t) => t > Number(bucket[0]));
      bucket = [bucket[0], next.length ? String(Math.min(...next)) : to];
    }
    if (acts) {
      if (bucket && type !== 'table') [from, to] = [type === 'event' ? bucket[0] : String(Number(bucket[0])), bucket[1]];
      const { trellis, context } = click;
      const more = { earliest: from, latest: to };
      if (trellis) Object.assign(more, { 'trellis.name': trellis.name, 'trellis.value': trellis.value });
      if (board.scripts?.click(def.id, type, { ...context, ...more }, fields?.[0])) return;
      return board.run(def.drilldown, { ...context, ...more }, fields);
    }
    if (board.scripts?.click(def.id, type, { ...click.context, earliest: bucket?.[0] ?? from, latest: bucket?.[1] ?? to }, fields?.[0])) return;
    const { name, name2, row } = click;
    const query = drill(search.query, { name, value: row[name], name2, value2: row[name2], row, whole: type === 'table' && asked === 'row', trellis: click.trellis });
    onsearch({ query, earliest: bucket?.[0] ?? (from || '0'), latest: bucket?.[1] ?? (to || 'now') });
  }
  // An event gives the second that starts at its instant.
  function pickEvent(row, name, value) {
    const click = clickContext(row, Object.keys(row), name, name, { iso: true });
    const at = Date.parse(row._time) / 1000;
    const text = [value].flat().join(',');
    Object.assign(click.context, { 'click.value': text, 'click.value2': text });
    if (!acts && board.scripts?.click(def.id, type, click.context, name)) return;
    if (!acts) return onsearch({ query: drill(search.query, { name, name2: name, value2: value }), earliest: search.range[0] || '0', latest: search.range[1] || 'now' });
    select({ ...click, span: [at.toFixed(3), String(+(at + 1).toFixed(3))] }, [name]);
  }
  const rendered = () => board.scripts?.rendered(def.id);
  $effect(() => {
    search.data;
    options;
    if (type !== 'table') untrack(rendered);
  });
  const source = def.html?.src && page();
  if (source) board.loading.push(source);

  async function page() {
    const { source, styles } = await loadHtml(board.app, def.html.src);
    board.styles = [...board.styles, ...styles];
    return source;
  }
  // <viz type="app.name">: its options carry its name; "urbex.tokens" cites the tokens it may change.
  const own = $derived(Object.fromEntries(Object.entries(options).map(([k, v]) => [k.startsWith(`${def.viz}.`) ? k.slice(def.viz.length + 1) : k, v]).filter(([k]) => !/^(urbex\.tokens|height|drilldown)$/.test(k))));
  const lent = $derived(Object.fromEntries(names(options['urbex.tokens']).map((t) => [t, board.get(t)])));
  const custom = !['chart', 'table', 'single', 'event', 'list', 'map', 'html'].includes(type);
</script>

{#snippet draw(data, onselect, h, shared)}
  {#if type === 'chart'}<Chart {data} {options} height={h} {onselect} {shared} />
  {:else}<Single {data} {options} {onselect} />{/if}
{/snippet}

{#if editing || board.shown(def)}
  <div class={['sx-item dashboard-element', `is-${type}`, type]} id={def.id || undefined}>
    {#if title || (search.query && type !== 'html')}
      <div class="sx-title panel-head">
        {#if title}<h3 class="dashboard-element-title">{board.text(title)}</h3>{/if}
        {#if search.query && (['done', 'error', 'blocked'].includes(search.status) || search.quiet)}
          <button class="link" title={tr('Open in search')} aria-label={tr('Open in search')} onclick={() => onsearch({ query: search.query, earliest: search.earliest || '0', latest: search.latest || 'now' })}>⌕</button>
        {/if}
      </div>
    {/if}
    <div class={['panel-body', { html: type === 'html' }]}>
    {#if type === 'html'}
      {#if def.html.src}
        {#await source}<progress aria-label={tr('Loading')}></progress>
        {:then source}<Html {source} base={staticFile(board.app, def.html.src)} />
        {:catch e}<p class="error">{e.message}</p>{/await}
      {:else}<Html source={def.html.source} />{/if}
    {:else if search.status === 'waiting'}
      <p class="muted">{search.missing.length ? tr('Waiting for an input ({names}).', { names: search.missing.map((m) => `$${m}$`).join(', ') }) : tr('Waiting for the form to be submitted.')}</p>
    {:else if search.status === 'blocked'}
      <p class="muted">{tr('Search held back: it contains the command “{name}”.', { name: search.error })}</p>
    {:else if search.status === 'error'}
      <p class="error" role="alert">{search.error}</p>
    {:else}
      {#if search.status === 'running' && !search.quiet}<progress aria-label={tr('Loading')} value={search.progress || undefined}></progress>{/if}
      {#if search.data}
        {#if parts}
          <div class="sx-trellis" style:--size="{size}px">
            {#each parts as p (p.name)}<div><h4>{p.name}</h4>{@render draw(p.data, inPart(p), 160, shared)}</div>{/each}
          </div>
        {:else if type === 'chart' || type === 'single'}{@render draw(search.data, clickable ? select : undefined, height)}
        {:else if type === 'event' || type === 'list'}<div class="events scroll"><EventList events={search.data.rows} onselect={clickable ? pickEvent : undefined} /></div>
        {:else if type === 'map' && (options['mapping.type'] !== 'choropleth' || search.data.fields.includes('geom'))}<MapView data={search.data} {height} onselect={clickable ? select : undefined} />
        {:else}
          {#snippet table()}
          {#if custom || type === 'map'}<p class="muted">{tr('The “{name}” display is not supported: here is its data.', { name: def.viz || 'choropleth' })}</p>{/if}
          <Table data={search.data} {options} formats={def.formats} only={def.fields} renderers={board.renderers[def.id]} onrender={rendered} total={search.total} onselect={clickable ? select : undefined} />
          {/snippet}
          {#if type === 'viz'}
            <Extension id={def.viz} title={board.text(title)} data={search.data} options={own} tokens={lent} {height} missing={table}
              onpick={clickable && (acts || !Object.keys(lent).length) ? (row, field) => select(clickContext(row, search.data.fields, search.data.fields[0], field, { iso: true }), [field]) : undefined}
              onset={(name, value) => (value === undefined ? board.run([{ actions: [{ type: 'unset', token: name }] }], {}) : board.assign(name, value))} />
          {:else}{@render table()}{/if}
        {/if}
        {#each search.messages as m}<p class="muted">{m.text}</p>{/each}
      {/if}
    {/if}
    </div>
  </div>
{/if}
