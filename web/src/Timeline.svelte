<script>
  import { tr } from './i18n.js';
  import { fmt, fmtAxis, fmtTick, fmtTime, ticks } from './format.js';

  // buckets : [{ start (ms), end (ms), count }]
  let { buckets, onzoom } = $props();

  let width = $state(800);
  let hover = $state(null);
  const height = 130, left = 48, bottom = 20, top = 8;

  let yTicks = $derived(ticks(Math.max(...buckets.map((b) => b.count), 0), 3));
  let max = $derived(yTicks.at(-1));
  let slot = $derived((Math.max(width, 200) - left) / Math.max(buckets.length, 1));
  let bar = $derived(Math.max(1, Math.min(24, slot - 2)));
  let span = $derived(buckets.length ? buckets.at(-1).end - buckets[0].start : 0);
  let every = $derived(Math.max(1, Math.ceil(buckets.length / Math.max(2, Math.floor(width / 100)))));

  const y = (v) => top + (height - top - bottom) * (1 - v / max);
  // Column with a rounded top, square base.
  function column(x, v) {
    const h = y(0) - y(v);
    const r = Math.min(4, bar / 2, h);
    return `M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`;
  }
</script>

<figure class="chart" bind:clientWidth={width}>
  <svg {width} {height} role="group" aria-label={tr('Events over time')}>
    {#each yTicks as t}
      <line class="grid" x1={left} x2={width} y1={y(t)} y2={y(t)} />
      <text class="tick" x={left - 6} y={y(t) + 4} text-anchor="end">{fmtAxis(t)}</text>
    {/each}
    {#each buckets as b, i (b.start)}
      {const x = $derived(left + i * slot + (slot - bar) / 2)}
      {#if b.count}<path class={['mark', { dim: hover !== null && hover !== i }]} d={column(x, b.count)} />{/if}
      {#if i % every === 0}<text class="tick" x={x} y={height - 5}>{fmtTick(b.start, span)}</text>{/if}
      <rect
        class="hit" x={left + i * slot} y="0" width={slot} height={height - bottom}
        role="button" tabindex="0" aria-label={tr('{time}: {n} events, zoom in', { time: fmtTime(b.start), n: fmt(b.count) })}
        onpointerenter={() => (hover = i)} onpointerleave={() => (hover = null)}
        onfocus={() => (hover = i)} onblur={() => (hover = null)}
        onclick={() => onzoom(b.start, b.end)} onkeydown={(e) => e.key === 'Enter' && onzoom(b.start, b.end)}
      />
    {/each}
    <line class="axis" x1={left} x2={width} y1={y(0)} y2={y(0)} />
  </svg>
  {#if hover !== null && buckets[hover]}
    <div class="tooltip" style:left="{Math.min(left + hover * slot, width - 180)}px" style:top="0">
      <strong>{fmt(buckets[hover].count)}</strong> {tr('events')}<br />{fmtTime(buckets[hover].start)}
    </div>
  {/if}
</figure>
