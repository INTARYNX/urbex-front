<script>
  import { tr } from '../i18n.js';
  import { fmt, fmtAxis, fmtPercent, fmtTick, fmtTime } from '../format.js';
  import { clickContext, color, colorMap, colors, isNumber, numbers, on, seriesColor } from './format.js';

  let { data, options, height = 250, onselect, shared } = $props();

  let width = $state(600);
  let hover = $state(null);

  const opt = (name) => options[`charting.${name}`];
  let type = $derived(opt('chart') ?? 'column');
  let fields = $derived(data.fields.filter((f) => !f.startsWith('_') || f === '_time'));
  let rows = $derived(data.rows);
  let category = $derived(fields.includes('_time') ? '_time' : fields[0]);
  let overTime = $derived(category === '_time');
  let fixed = $derived(colorMap(opt('fieldColors')));
  let palette = $derived(colors(opt('seriesColors')));
  let hidden = $derived((opt('data.fieldHideList') ?? '').replace(/^\[|\]$|"/g, '').split(',').map((s) => s.trim()));
  let overlays = $derived((opt('chart.overlayFields') ?? '').replace(/^\[|\]$|"/g, '').split(',').map((s) => s.trim()).filter(Boolean));
  let second = $derived(on(opt('axisY2.enabled')));

  const MAX = 24;
  const number = (v) => (isNumber(v) ? Number(v) : null);
  let measures = $derived(fields.filter((f) => f !== category && !hidden.includes(f) && rows.some((r) => isNumber(r[f]))));
  let series = $derived.by(() => {
    const nulls = opt('chart.nullValueMode');
    return measures.slice(0, MAX).map((name, i) => ({
      name, color: fixed[name] ?? palette[i % palette.length] ?? seriesColor(i),
      values: rows.map((r) => number(r[name]) ?? (nulls === 'zero' ? 0 : null)),
      line: type === 'line' || overlays.includes(name), over: overlays.includes(name) && second,
    }));
  });

  let gauge = $derived(/gauge$/i.test(type));
  let round = $derived(type === 'pie');
  let cloud = $derived(type === 'scatter' || type === 'bubble');
  let bar = $derived(type === 'bar');
  let split = $derived(on(opt('layout.splitSeries')) && series.length > 1 && !round && !gauge && !cloud);
  let mode = $derived(split ? 'default' : (opt('chart.stackMode') ?? 'default'));
  let stacked = $derived(mode !== 'default' && type !== 'line');

  const stackable = (s) => !s.line;
  /** Bas et haut de chaque valeur : empilés, ou depuis zéro. */
  let spans = $derived.by(() => {
    const up = rows.map(() => 0);
    const down = rows.map(() => 0);
    const totals = rows.map((_, i) => series.filter(stackable).reduce((t, s) => t + Math.abs(s.values[i] ?? 0), 0));
    return series.map((s) => s.values.map((v, i) => {
      if (v === null) return null;
      if (!stacked || !stackable(s)) return [0, v];
      const n = mode === 'stacked100' ? (totals[i] ? (100 * v) / totals[i] : 0) : v;
      const from = n < 0 ? down : up;
      const start = from[i];
      from[i] += n;
      return [start, from[i]];
    }));
  });

  function axis(list, prefix) {
    const values = list.flatMap((k) => spans[k].flatMap((s) => s ?? []));
    const log = opt(`${prefix}.scale`) === 'log';
    let max = number(opt(`${prefix}.maximumNumber`)) ?? Math.max(...values.filter(Number.isFinite), shared?.max ?? 0, log ? 1 : 0);
    let min = number(opt(`${prefix}.minimumNumber`)) ?? Math.min(...values.filter(Number.isFinite), shared?.min ?? 0, log ? 1 : 0);
    if (!(max > min)) max = min + 1;
    if (log) {
      const top = Math.ceil(Math.log10(Math.max(max, 1.0001)));
      return { ticks: Array.from({ length: top + 1 }, (_, i) => 10 ** i), at: (v) => Math.log10(Math.max(v, 1)) / top };
    }
    const step = nice((max - min) / 4);
    const [low, high] = [Math.floor(min / step + 1e-9) * step, Math.ceil(max / step - 1e-9) * step];
    const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => +(low + i * step).toPrecision(12));
    return { ticks, at: (v) => Math.min(1, Math.max(0, (v - low) / (high - low))) };
  }
  function nice(raw) {
    const mag = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw * 0.999) * mag;
  }

  // Une bande par graphique : une seule, ou une par série si elles sont séparées.
  let bands = $derived(split ? series.map((_, k) => [k]) : [series.map((_, k) => k)]);
  let legend = $derived((opt('legend.placement') ?? 'right') === 'none' || split || (series.length < 2 && !round) ? 'none' : (opt('legend.placement') ?? 'right'));
  const collapsed = (name) => opt(`${name}.visibility`) === 'collapsed';
  let titleX = $derived(collapsed('axisTitleX') ? '' : (opt('axisTitleX.text') ?? (overTime ? '' : category)));
  let titleY = $derived(collapsed('axisTitleY') ? '' : (opt('axisTitleY.text') ?? (series.length === 1 && !shared ? series[0].name : '')));

  let times = $derived(overTime ? rows.map((r) => Date.parse(r._time)) : []);
  let span = $derived(times.length ? times.at(-1) - times[0] : 0);
  let labelWidth = $derived(bar ? Math.min(width * 0.35, 20 + 6.2 * Math.max(0, ...rows.slice(0, 200).map((r) => String(r[category] ?? '').length))) : 0);
  let left = $derived(bar ? labelWidth : 52);
  let right = $derived(second && series.some((s) => s.over) ? 48 : 12);
  let inner = $derived(Math.max(20, width - left - right));
  const TOP = 8;
  let tall = $derived(!bar && !overTime && rows.length * Math.max(24, ...rows.slice(0, 60).map((r) => 6.4 * String(r[category] ?? '').length)) > inner);
  let foot = $derived(bar ? 22 : tall ? Math.min(90, 14 + 4.4 * Math.max(0, ...rows.map((r) => String(r[category] ?? '').length))) : 22);
  let plot = $derived(Math.max(40, (height - foot) / bands.length - TOP));
  let slot = $derived((bar ? plot : inner) / Math.max(1, rows.length));
  let columns = $derived(series.some((s) => !s.line) && type !== 'area');
  // Avec des colonnes, chaque ligne a sa case ; sinon le temps donne la position.
  let x = $derived((i) => left + (columns || !overTime || !span ? slot * (i + 0.5) : (inner * (times[i] - times[0])) / span));
  let every = $derived(Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(inner / (overTime ? 90 : tall ? 16 : 1))))));

  const drawn = (k) => {
    let d = '';
    const [list, connect] = [spans[k], opt('chart.nullValueMode') === 'connect'];
    let open = false;
    list.forEach((s, i) => {
      if (!s) { if (!connect) open = false; return; }
      d += `${open ? 'L' : 'M'}${x(i)} ${place(k)(s[1])}`;
      open = true;
    });
    return d;
  };
  const filled = (k) => {
    const y = place(k);
    let d = '';
    for (let i = 0; i < rows.length; ) {
      if (!spans[k][i]) { i++; continue; }
      let j = i;
      while (j + 1 < rows.length && spans[k][j + 1]) j++;
      const run = Array.from({ length: j - i + 1 }, (_, n) => i + n);
      d += `M${run.map((n) => `${x(n)} ${y(spans[k][n][1])}`).join('L')}L${run.reverse().map((n) => `${x(n)} ${y(spans[k][n][0])}`).join('L')}Z`;
      i = j + 1;
    }
    return d;
  };
  let axes = $derived(bands.map((list) => ({
    main: axis(list.filter((k) => !series[k].over), 'axisY'),
    side: list.some((k) => series[k].over) ? axis(list.filter((k) => series[k].over), 'axisY2') : null,
  })));
  const bandOf = (k) => (split ? k : 0);
  const place = (k) => {
    const b = bandOf(k);
    const a = series[k].over ? axes[b].side : axes[b].main;
    return (v) => (bar ? left + inner * a.at(v) : TOP + b * (plot + TOP) + plot * (1 - a.at(v)));
  };
  /** Rectangle d'une barre : groupées, ou empilées avec un filet entre elles. */
  function box(k, i) {
    const s = spans[k][i];
    if (!s) return null;
    const mates = series.map((_, n) => n).filter((n) => !series[n].line);
    const count = stacked || split ? 1 : mates.length;
    const thick = Math.max(1, Math.min(48, (slot * 0.8) / count - (count > 1 ? 1 : 0)));
    const group = count * thick + (count - 1);
    const at = slot * (i + 0.5) - group / 2 + (stacked || split ? 0 : mates.indexOf(k) * (thick + 1));
    const [a, b] = [place(k)(s[0]), place(k)(s[1])].sort((p, q) => p - q);
    const gap = stacked && b - a > 3 ? 1 : 0;
    return bar ? { x: a, y: TOP + at, width: Math.max(1, b - a - gap), height: thick } : { x: left + at, y: a + gap, width: thick, height: Math.max(s[1] ? 1 : 0, b - a - gap) };
  }
  const name = (i) => (overTime ? fmtTime(times[i]) : String([rows[i][category] ?? ''].flat().join(', ')));
  let labelled = $derived(['all', 'minmax'].includes(opt('chart.showDataLabels')) && rows.length * series.length <= 60);

  // --- secteurs
  let slices = $derived.by(() => {
    if (!round) return [];
    const measure = measures[0];
    const all = rows.map((row) => ({ row, name: String([row[category] ?? ''].flat().join(', ')), value: number(row[measure]) ?? 0 })).filter((s) => s.value > 0);
    const total = all.reduce((t, s) => t + s.value, 0);
    const limit = Number(opt('chart.sliceCollapsingThreshold') ?? 0.01);
    const small = all.filter((s) => s.value / total < limit);
    const kept = small.length > 1 ? all.filter((s) => !small.includes(s)) : all;
    if (small.length > 1) kept.push({ name: `${tr('Other')} (${small.length})`, value: small.reduce((t, s) => t + s.value, 0) });
    let angle = 0;
    return kept.map((s, i) => {
      const start = angle;
      angle += (2 * Math.PI * s.value) / total;
      return { ...s, start, end: angle, part: s.value / total, color: fixed[s.name] ?? palette[i % palette.length] ?? seriesColor(i) };
    });
  });
  let radius = $derived(Math.max(20, Math.min(height / 2 - 12, width / 4)));
  const point = (a, r) => `${r * Math.sin(a)} ${-r * Math.cos(a)}`;
  const wedge = (s) => (s.part > 0.9999 ? `M0 ${-radius}A${radius} ${radius} 0 1 1 -0.01 ${-radius}Z` : `M0 0L${point(s.start, radius)}A${radius} ${radius} 0 ${s.end - s.start > Math.PI ? 1 : 0} 1 ${point(s.end, radius)}Z`);

  // --- nuages : [série], x, y [, taille]
  let dots = $derived.by(() => {
    if (!cloud) return null;
    const named = fields.length > (type === 'bubble' ? 3 : 2) || !rows.some((r) => isNumber(r[fields[0]]));
    const [fx, fy, fs] = named ? fields.slice(1) : fields;
    const groups = named ? [...new Set(rows.map((r) => String(r[fields[0]])))] : [''];
    const list = rows.filter((r) => isNumber(r[fx]) && isNumber(r[fy])).map((r) => ({ row: r, x: +r[fx], y: +r[fy], size: type === 'bubble' ? +r[fs] || 0 : 0, group: named ? groups.indexOf(String(r[fields[0]])) : 0 }));
    const scale = (k) => {
      const [lo, hi] = [Math.min(...list.map((d) => d[k])), Math.max(...list.map((d) => d[k]))];
      const step = nice((hi - lo || Math.abs(hi) || 1) / 4);
      const [a, b] = [Math.floor(lo / step) * step, Math.ceil(hi / step + 1e-9) * step];
      return { ticks: Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => +(a + i * step).toPrecision(12)), at: (v) => (v - a) / (b - a || 1) };
    };
    const top = Math.max(...list.map((d) => d.size), 1);
    return { fx, fy, fs, groups, list, sx: scale('x'), sy: scale('y'), r: (d) => (type === 'bubble' ? 4 + 22 * Math.sqrt(d.size / top) : 4) };
  });

  // --- jauges : valeur et bornes, par options ou par la commande `gauge`
  let dial = $derived.by(() => {
    if (!gauge) return null;
    const given = numbers(opt('chart.rangeValues'));
    const value = number(rows[0]?.[fields[0]]);
    const bounds = given.length > 1 ? given : fields.slice(1).map((f) => number(rows[0]?.[f])).filter((v) => v !== null);
    const steps = bounds.length > 1 ? bounds : [0, 30, 70, 100];
    const own = colors(opt('gaugeColors'));
    const tints = own.length ? own : ['#53a051', '#f8be34', '#dc4e41'];
    const at = (v) => Math.min(1, Math.max(0, (v - steps[0]) / (steps.at(-1) - steps[0] || 1)));
    return { value, steps, at, zones: steps.slice(1).map((s, i) => ({ from: at(steps[i]), to: at(s), color: tints[Math.min(i, tints.length - 1)] })) };
  });
  const arc = (from, to, r) => {
    const a = (t) => -Math.PI * 0.75 + t * Math.PI * 1.5;
    return `M${point(a(from), r)}A${r} ${r} 0 ${(to - from) * 1.5 > 1 ? 1 : 0} 1 ${point(a(to), r)}`;
  };

  function pick(row, k) {
    if (!onselect || !row) return;
    onselect(clickContext(row, data.fields, category, measures[k]), [category, measures[k]]);
  }
  function move(event) {
    const r = event.currentTarget.getBoundingClientRect();
    const p = bar ? (event.clientY - r.top - TOP) / slot : columns || !overTime || !span ? (event.clientX - r.left - left) / slot : null;
    if (p !== null) hover = p >= 0 && p < rows.length ? Math.floor(p) : null;
    else hover = rows.reduce((b, _, i) => (Math.abs(x(i) - event.clientX + r.left) < Math.abs(x(b) - event.clientX + r.left) ? i : b), 0);
  }
  const nearest = (event) => {
    if (hover === null) return;
    const r = event.currentTarget.getBoundingClientRect();
    const [px, py] = [event.clientX - r.left, event.clientY - r.top];
    let best = 0;
    let gap = Infinity;
    series.forEach((s, k) => {
      const v = spans[k][hover];
      if (!v) return;
      const b = s.line || type === 'area' ? null : box(k, hover);
      const g = b ? (px >= b.x - 1 && px <= b.x + b.width + 1 && py >= b.y - 1 && py <= b.y + b.height + 1 ? 0 : 1e3 + Math.abs(py - b.y)) : Math.abs(place(k)(v[1]) - py);
      if (g < gap) [best, gap] = [k, g];
    });
    pick(rows[hover], best);
  };
  let rule = $derived(hover === null || round || cloud || gauge ? null : x(hover));
</script>

{#snippet key(items)}
  <ul class="legend">{#each items as s}<li title={s.name}><span class="key" style:background={s.color}></span>{s.name}</li>{/each}</ul>
{/snippet}

<figure class={['chart sx-chart', `legend-${round ? 'right' : legend}`]}>
  <div class="sx-plot" bind:clientWidth={width}>
    {#if !rows.length}
      <p class="muted">{tr('No results.')}</p>
    {:else if dial}
      {#if dial.value === null}<p class="muted">{tr('No value.')}</p>
      {:else if type === 'radialGauge'}
        {@const r = Math.min(height, width) / 2 - 16}
        <svg {width} {height} role="img" aria-label={tr('Gauge: {value}', { value: dial.value })}><g transform="translate({width / 2} {height / 2 + 8})">
          {#each dial.zones as z}<path d={arc(z.from, z.to, r)} fill="none" stroke={z.color} stroke-width="12" />{/each}
          <line x1="0" y1="0" x2={r * 0.8 * Math.sin(-Math.PI * 0.75 + dial.at(dial.value) * Math.PI * 1.5)} y2={-r * 0.8 * Math.cos(-Math.PI * 0.75 + dial.at(dial.value) * Math.PI * 1.5)} class="needle" />
          <text class="gauge" y={r * 0.65} text-anchor="middle">{fmt(dial.value)}</text>
        </g></svg>
      {:else}
        <div class="sx-gauge"><strong>{fmt(dial.value)}</strong>
          <div class="sx-zones">{#each dial.zones as z}<span style="flex:{z.to - z.from};background:{z.color}"></span>{/each}<i style:left="{100 * dial.at(dial.value)}%"></i></div>
          <div class="sx-steps">{#each dial.steps as s}<span>{fmtAxis(s)}</span>{/each}</div>
        </div>
      {/if}
    {:else if dots}
      <svg {width} {height} role="img" aria-label={tr('{y} against {x}', { y: dots.fy, x: dots.fx })}>
        {#each dots.sy.ticks as t}{@const y = TOP + (height - 30 - TOP) * (1 - dots.sy.at(t))}<line class="grid" x1={left} x2={width - 12} y1={y} y2={y} /><text class="tick" x={left - 6} y={y + 4} text-anchor="end">{fmtAxis(t)}</text>{/each}
        {#each dots.sx.ticks as t}<text class="tick" x={left + inner * dots.sx.at(t)} y={height - 14} text-anchor="middle">{fmtAxis(t)}</text>{/each}
        {#each dots.list as d}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <circle class="dot" class:clickable={onselect} cx={left + inner * dots.sx.at(d.x)} cy={TOP + (height - 30 - TOP) * (1 - dots.sy.at(d.y))} r={dots.r(d)} fill={palette[d.group] ?? seriesColor(d.group)} fill-opacity={type === 'bubble' ? 0.6 : 1}
            onclick={() => onselect?.(clickContext(d.row, data.fields, dots.fx, dots.fy), [dots.fx, dots.fy])}><title>{dots.groups[d.group]} {[[dots.fx, d.x], [dots.fy, d.y], ...(dots.fs && type === 'bubble' ? [[dots.fs, d.size]] : [])].map(([name, v]) => tr('{name}: {value}', { name, value: fmt(v) })).join(', ')}</title></circle>
        {/each}
      </svg>
      {#if dots.groups.length > 1}{@render key(dots.groups.slice(0, 20).map((g, i) => ({ name: g, color: palette[i] ?? seriesColor(i) })))}{/if}
    {:else if !measures.length}
      <p class="muted">{tr('Nothing to plot: no numeric column.')}</p>
    {:else if round}
      <svg {width} {height} role="img" aria-label={tr('Breakdown of {name}', { name: measures[0] })}><g transform="translate({width / 2} {height / 2})">
        {#each slices as s}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <path class="slice" class:clickable={onselect && s.row} d={wedge(s)} fill={s.color} onclick={() => pick(s.row, 0)}><title>{tr('{name}: {value}', { name: s.name, value: fmt(s.value) })} ({fmtPercent(s.part)})</title></path>
          {#if s.part > 0.04}{@const m = (s.start + s.end) / 2}<text class="tick" x={(radius + 8) * Math.sin(m)} y={-(radius + 8) * Math.cos(m) + 4} text-anchor={Math.sin(m) < 0 ? 'end' : 'start'}>{fmtPercent(s.part)}</text>{/if}
        {/each}
      </g></svg>
    {:else}
      {#if bar ? titleX : titleY}<div class="sx-axis">{bar ? titleX : titleY}</div>{/if}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <svg {width} {height} role="img" aria-label={measures.join(', ')} class:clickable={onselect} onpointermove={move} onpointerleave={() => (hover = null)} onclick={nearest}>
        {#each axes as a, b}
          {@const start = TOP + b * (plot + TOP)}
          {#each a.main.ticks as t}
            {#if bar}<line class="grid" x1={left + inner * a.main.at(t)} x2={left + inner * a.main.at(t)} y1={start} y2={start + plot} /><text class="tick" x={left + inner * a.main.at(t)} y={start + plot + 15} text-anchor="middle">{fmtAxis(t)}</text>
            {:else}<line class="grid" x1={left} x2={left + inner} y1={start + plot * (1 - a.main.at(t))} y2={start + plot * (1 - a.main.at(t))} /><text class="tick" x={left - 6} y={start + plot * (1 - a.main.at(t)) + 4} text-anchor="end">{fmtAxis(t)}</text>{/if}
          {/each}
          {#if a.side}{#each a.side.ticks as t}<text class="tick" x={left + inner + 6} y={start + plot * (1 - a.side.at(t)) + 4}>{fmtAxis(t)}</text>{/each}{/if}
          {#if split}<text class="sx-band" x={left + 4} y={start + 11}>{series[b].name}</text>{/if}
        {/each}
        {#if hover !== null}
          {#if bar}<rect class="sx-hover" x="0" width={width} y={TOP + slot * hover} height={slot} />
          {:else if columns}<rect class="sx-hover" x={left + slot * hover} width={slot} y={TOP} height={height - foot - TOP} />
          {:else}<line class="axis" x1={rule} x2={rule} y1={TOP} y2={height - foot} />{/if}
        {/if}
        {#each series as s, k}
          {#if s.line}<path class="line" d={drawn(k)} style:stroke={s.color} stroke-dasharray={{ shortDash: '6 4', dot: '2 4', longDash: '12 5' }[opt('lineDashStyle')]} />
            {#if s.values.length === 1 || on(opt('chart.showMarkers')) || s.values.some((v, i) => v !== null && (s.values[i - 1] ?? null) === null && (s.values[i + 1] ?? null) === null)}
              {#each s.values as v, i}{#if v !== null}<circle cx={x(i)} cy={place(k)(v)} r="3" fill={s.color} />{/if}{/each}
            {/if}
          {:else if type === 'area'}<path d={filled(k)} fill={s.color} fill-opacity={stacked ? 0.75 : 0.25} /><path class="line" d={drawn(k)} style:stroke={s.color} />
          {:else}{#each rows as _, i}{@const r = box(k, i)}{#if r}<rect {...r} rx={Math.min(3, r.width / 3, r.height / 3)} fill={s.color} />{/if}{/each}{/if}
          {#if hover !== null && (s.line || type === 'area') && spans[k][hover]}<circle class="dot" cx={rule} cy={place(k)(spans[k][hover][1])} r="4" style:fill={s.color} />{/if}
          {#if labelled}{#each spans[k] as v, i}{#if v}<text class="tick" x={bar ? place(k)(v[1]) + 4 : x(i)} y={bar ? TOP + slot * (i + 0.5) + 4 : place(k)(v[1]) - 5} text-anchor={bar ? 'start' : 'middle'}>{fmtAxis(s.values[i])}</text>{/if}{/each}{/if}
        {/each}
        {#each rows as r, i}
          {#if bar}
            {#if i % Math.max(1, Math.ceil(13 / slot)) === 0}<text class="tick" x={left - 6} y={TOP + slot * (i + 0.5) + 4} text-anchor="end">{name(i).slice(0, Math.floor(labelWidth / 6))}</text>{/if}
          {:else if i % every === 0}
            {#if tall}<text class="tick" transform="translate({x(i) + 3} {height - foot + 12}) rotate(-45)" text-anchor="end">{name(i).length > 20 ? `${name(i).slice(0, 19)}…` : name(i)}</text>
            {:else}<text class="tick" x={x(i)} y={height - foot + 16} text-anchor="middle">{overTime ? fmtTick(times[i], span) : name(i)}</text>{/if}
          {/if}
        {/each}
      </svg>
      {#if bar ? titleY : titleX}<div class="sx-axis center">{bar ? titleY : titleX}</div>{/if}
      {#if hover !== null && rows[hover]}
        <div class="tooltip" style:left="{bar ? width * 0.5 : Math.max(0, rule > width / 2 ? rule - 210 : rule + 12)}px" style:top="{bar ? Math.max(0, TOP + slot * hover - 10) : 24}px">
          {name(hover)}
          {#each series.map((s, k) => [s, k]).filter(([s]) => s.values[hover] !== null).slice(0, 12) as [s]}<div><span class="key" style:background={s.color}></span><strong>{fmt(s.values[hover])}</strong> {s.name}</div>{/each}
        </div>
      {/if}
      {#if measures.length > MAX}<p class="muted">{tr('{shown} series out of {total}.', { shown: MAX, total: measures.length })}</p>{/if}
    {/if}
  </div>
  {#if round && slices.length}{@render key(slices)}{:else if legend !== 'none' && !dots && !dial && series.length}{@render key(series)}{/if}
</figure>
