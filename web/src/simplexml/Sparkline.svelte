<script>
  import { tr } from '../i18n.js';
  import { color } from './format.js';

  let { values, options = {}, width = 110, height = 22 } = $props();

  let h = $derived(Number.parseInt(options.height) || height);
  let nums = $derived(values.map((v) => (Number.isFinite(v) ? v : 0)));
  let min = $derived(Math.min(0, ...nums));
  let max = $derived(Math.max(...nums, min + 1e-9));
  let line = $derived(color(options.lineColor ?? options.barColor) ?? 'var(--series-1)');
  let x = $derived((i) => 2 + ((width - 4) * i) / Math.max(1, nums.length - 1));
  let y = $derived((v) => 2 + (h - 4) * (1 - (v - min) / (max - min)));
  let path = $derived(nums.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join(''));
</script>

<svg {width} height={h} viewBox="0 0 {width} {h}" style="max-width:100%" role="img" aria-label={tr('Trend: {values}', { values: nums.join(', ') })}>
  {#if options.type === 'bar'}
    {#each nums as v, i}<rect x={(width * i) / nums.length} width={Math.max(1, width / nums.length - 1)} y={y(Math.max(v, 0))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={line} />{/each}
  {:else}
    {#if color(options.fillColor)}<path d="{path}L{x(nums.length - 1)} {h}L{x(0)} {h}Z" fill={color(options.fillColor)} opacity="0.35" />{/if}
    <path d={path} fill="none" stroke={line} stroke-width="1.5" stroke-linejoin="round" />
  {/if}
</svg>
