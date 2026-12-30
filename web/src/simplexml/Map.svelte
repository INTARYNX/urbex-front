<script>
  import { tr, trn } from '../i18n.js';
  import { fmt } from '../format.js';
  import { clickContext, isNumber, seriesColor } from './format.js';

  let { data, height = 400, onselect, link } = $props();

  let width = $state(600);
  let land = $state.raw('');
  // Embedded outlines: no map background is requested from an outside service.
  import('world-atlas/land-110m.json').then(({ default: topology }) => (land = outline(topology)));

  function outline({ arcs, transform: { scale, translate }, objects }) {
    const lines = arcs.map((arc) => { let [x, y] = [0, 0]; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
    // An island straddling the 180th meridian stays on one side only.
    const whole = (points) => (points.every(([x]) => Math.abs(x) > 170) ? points.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : points);
    const ring = (list) => `M${whole(list.flatMap((i) => (i < 0 ? [...lines[~i]].reverse() : lines[i]))).map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}Z`;
    return objects.land.geometries.flatMap((g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs)).flat().map(ring).join('');
  }

  // `geostats`: latitude, longitude, then one column per series.
  let lat = $derived(data.fields.find((f) => /^(latitude|lat)$/i.test(f)));
  let lon = $derived(data.fields.find((f) => /^(longitude|lon|lng)$/i.test(f)));
  let series = $derived(data.fields.filter((f) => !f.startsWith('_') && ![lat, lon, 'geobin', '_geo'].includes(f) && data.rows.some((r) => isNumber(r[f]))));
  let points = $derived(data.rows.filter((r) => isNumber(r[lat]) && isNumber(r[lon])).map((row) => {
    const parts = series.map((s) => Number(row[s]) || 0);
    return { row, x: Number(row[lon]), y: -Number(row[lat]), parts, total: parts.reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.total - a.total));
  let top = $derived(points[0]?.total || 1);

  // Frame: the points, with a margin, without exceeding the world.
  let view = $derived.by(() => {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    let [w, h] = [Math.max(40, (Math.max(...xs) - Math.min(...xs)) * 1.25), Math.max(20, (Math.max(...ys) - Math.min(...ys)) * 1.25)];
    const ratio = width / height;
    if (w / h < ratio) w = h * ratio; else h = w / ratio;
    if (w > 360) { w = 360; h = 360 / ratio; }
    const [cx, cy] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
    return { x: Math.min(180 - w, Math.max(-180, cx - w / 2)), y: cy - h / 2, w, h };
  });
  let unit = $derived(view.w / width);
  const slice = (from, to, r) => {
    const p = (t) => `${r * Math.sin(2 * Math.PI * t)} ${-r * Math.cos(2 * Math.PI * t)}`;
    return to - from > 0.9999 ? `M0 ${-r}A${r} ${r} 0 1 1 -0.0001 ${-r}Z` : `M0 0L${p(from)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${p(to)}Z`;
  };
</script>

<div bind:clientWidth={width}>
  {#if !points.length}<p class="muted">{tr('No point to place: “latitude” and “longitude” columns are needed.')}</p>
  {:else}
    <svg class="sx-map" {width} {height} viewBox="{view.x} {view.y} {view.w} {view.h}" role="img" aria-label={trn(points.length, 'Map of {n} point', 'Map of {n} points')}>
      <path class="land" d={land} />
      {#each points as p}
        {@const r = unit * (5 + 20 * Math.sqrt(p.total / top))}
        {@const href = link?.of(p.row)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <svelte:element this={href ? 'a' : 'g'} xmlns="http://www.w3.org/2000/svg" {href} target={href && link.outside ? '_blank' : undefined} transform="translate({p.x} {p.y})" class:clickable={onselect || href} onclick={() => onselect?.(clickContext(p.row, data.fields, lat, series[0]), [lat, lon])}>
          {#each p.parts as v, i}{@const from = p.parts.slice(0, i).reduce((a, b) => a + b, 0) / (p.total || 1)}{#if v}<path d={slice(from, from + v / p.total, r)} fill={seriesColor(i)} fill-opacity="0.75" />{/if}{/each}
          <title>{p.row[lat]}, {p.row[lon]}{series.map((s, i) => `\n${s} : ${fmt(p.parts[i])}`).join('')}</title>
        </svelte:element>
      {/each}
    </svg>
    {#if series.length > 1}<ul class="legend">{#each series as s, i}<li><span class="key" style:background={seriesColor(i)}></span>{s}</li>{/each}</ul>{/if}
  {/if}
</div>
