<script>
  import { tr } from './i18n.js';
  import { fmt, fmtAxis, fmtTick, fmtTime, ticks } from './format.js';

  // fields : colonnes renvoyées par Splunk ; rows : lignes (valeurs en texte).
  let { fields, rows } = $props();

  let width = $state(800);
  let hover = $state(null);
  let chosen = $state('');

  const isNumber = (v) => v !== undefined && v !== '' && Number.isFinite(Number(v));
  let visible = $derived(fields.filter((f) => !f.startsWith('_') || f === '_time'));
  let overTime = $derived(visible[0] === '_time');
  let measures = $derived(visible.slice(1).filter((f) => rows.some((r) => isNumber(r[f]))));

  // Courbes : 8 séries au plus, le reste est additionné dans « Autres ».
  let series = $derived.by(() => {
    const value = (r, f) => (isNumber(r[f]) ? Number(r[f]) : null);
    const make = (name, values, i) => ({ name, values, color: `var(--series-${i + 1})` });
    if (measures.length <= 8) return measures.map((f, i) => make(f, rows.map((r) => value(r, f)), i));
    const kept = measures.slice(0, 7).map((f, i) => make(f, rows.map((r) => value(r, f)), i));
    const rest = rows.map((r) => measures.slice(7).reduce((s, f) => s + (value(r, f) ?? 0), 0));
    return [...kept, make(tr('Other'), rest, 7)];
  });

  // Barres : une seule mesure à la fois, pour ne pas mélanger les unités.
  let measure = $derived(measures.includes(chosen) ? chosen : measures[0]);
  let bars = $derived(rows.slice(0, 30).map((r) => ({ label: String(r[visible[0]] ?? ''), value: Number(r[measure]) || 0 })));
  let barMax = $derived(Math.max(...bars.map((b) => Math.abs(b.value)), 0) || 1);

  const height = 300, left = 56, bottom = 24, top = 10, right = 12;
  let times = $derived(overTime ? rows.map((r) => Date.parse(r._time)) : []);
  let yTicks = $derived(ticks(Math.max(0, ...series.flatMap((s) => s.values.filter((v) => v !== null)))));
  let span = $derived(times.length ? times.at(-1) - times[0] : 0);
  let x = $derived((i) => left + (width - left - right) * (times.length > 1 ? (times[i] - times[0]) / span : 0.5));
  let y = $derived((v) => top + (height - top - bottom) * (1 - v / yTicks.at(-1)));
  let every = $derived(Math.max(1, Math.ceil(times.length / Math.max(2, Math.floor(width / 110)))));

  const path = (values) =>
    values.reduce((d, v, i) => (v === null ? d : `${d}${d && values[i - 1] !== null ? 'L' : 'M'}${x(i)} ${y(v)}`), '');

  function move(event) {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    hover = times.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0);
  }
</script>

<figure class="chart" bind:clientWidth={width}>
  {#if !rows.length}
    <p class="muted">{tr('No results for this search and time range.')}</p>
  {:else if !measures.length}
    <p class="muted">{tr('Nothing to plot: the result has no numeric column. Try for example')} <code>| stats count by host</code></p>
  {:else if overTime}
    {#if series.length > 1}
      <ul class="legend">
        {#each series as s}<li><span class="key" style:background={s.color}></span>{s.name}</li>{/each}
      </ul>
    {:else}
      <figcaption>{series[0].name}</figcaption>
    {/if}
    <svg {width} {height} role="img" aria-label={tr('Change over time')} onpointermove={move} onpointerleave={() => (hover = null)}>
      {#each yTicks as t}
        <line class="grid" x1={left} x2={width - right} y1={y(t)} y2={y(t)} />
        <text class="tick" x={left - 6} y={y(t) + 4} text-anchor="end">{fmtAxis(t)}</text>
      {/each}
      {#each times as t, i}
        {#if i % every === 0}<text class="tick" x={x(i)} y={height - 6} text-anchor="middle">{fmtTick(t, span)}</text>{/if}
      {/each}
      <line class="axis" x1={left} x2={width - right} y1={y(0)} y2={y(0)} />
      {#if hover !== null}<line class="axis" x1={x(hover)} x2={x(hover)} y1={top} y2={y(0)} />{/if}
      {#each series as s}
        <path class="line" d={path(s.values)} style:stroke={s.color} />
        {#each s.values as v, i}
          {#if v !== null && (hover === i || times.length === 1)}<circle class="dot" cx={x(i)} cy={y(v)} r="4" style:fill={s.color} />{/if}
        {/each}
      {/each}
    </svg>
    {#if hover !== null && times[hover]}
      <div class="tooltip" style:left="{Math.max(0, x(hover) > width / 2 ? x(hover) - 200 : x(hover) + 12)}px" style:top="40px">
        {fmtTime(times[hover])}
        {#each series as s}
          {#if s.values[hover] !== null}<div><span class="key" style:background={s.color}></span><strong>{fmt(s.values[hover])}</strong> {s.name}</div>{/if}
        {/each}
      </div>
    {/if}
  {:else}
    {#if measures.length > 1}
      <label>{tr('Measure')} <select value={measure} onchange={(e) => (chosen = e.currentTarget.value)}>{#each measures as m}<option>{m}</option>{/each}</select></label>
    {:else}
      <figcaption>{tr('{measure} by {field}', { measure, field: visible[0] })}</figcaption>
    {/if}
    <div class="bars">
      {#each bars as b}
        <div class="bar-label" title={b.label}>{b.label}</div>
        <div class="bar-track" title={tr('{name}: {value}', { name: b.label, value: fmt(b.value) })}>
          <div class="bar" style:width="calc((100% - 90px) * {Math.abs(b.value) / barMax})"></div>
          <span>{fmt(b.value)}</span>
        </div>
      {/each}
    </div>
    {#if rows.length > bars.length}<p class="muted">{tr('First 30 rows of {n}; the table shows them all.', { n: fmt(rows.length) })}</p>{/if}
  {/if}
</figure>
