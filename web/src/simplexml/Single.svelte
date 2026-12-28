<script>
  import { locale, tr } from '../i18n.js';
  import { clickContext, colors, inkOn, isNumber, numbers, on } from './format.js';
  import Sparkline from './Sparkline.svelte';

  // `link` : { of(ligne), outside }, une adresse au lieu d'un clic.
  let { data, options, onselect, link } = $props();

  // Couleurs de `rangemap` : le champ `range` porte la gravité.
  const LEVELS = { low: '#53a051', none: '#53a051', guarded: '#0877a6', elevated: '#f8be34', high: '#f1813f', severe: '#dc4e41' };

  let field = $derived(options.field && data.fields.includes(options.field) ? options.field : data.fields.find((f) => !f.startsWith('_')));
  let overTime = $derived(data.fields.includes('_time') && data.rows.length > 1);
  let rows = $derived(overTime ? data.rows.filter((r) => r[field] !== undefined && r[field] !== '') : data.rows);
  let row = $derived(overTime ? rows.at(-1) : rows[0]);
  let href = $derived(row && link?.of(row));
  let value = $derived(row?.[field]);
  let digits = $derived((options.numberPrecision ?? '').split('.')[1]?.length ?? 0);
  const show = (v, sign) => Number(v).toLocaleString(locale, {
    minimumFractionDigits: digits, maximumFractionDigits: options.numberPrecision ? digits : 2,
    useGrouping: on(options.useThousandSeparators, true), signDisplay: sign ? 'exceptZero' : 'auto',
  });

  let previous = $derived.by(() => {
    if (!overTime || rows.length < 2 || !on(options.showTrendIndicator, true)) return undefined;
    const m = (options.trendInterval ?? '').match(/^-(\d+)([smhdw])/);
    if (!m) return rows.at(-2)[field];
    const target = Date.parse(row._time) - m[1] * { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[m[2]];
    return rows.findLast((r) => Date.parse(r._time) <= target)?.[field];
  });
  let change = $derived(isNumber(value) && isNumber(previous) ? value - previous : null);
  let trend = $derived.by(() => {
    if (change === null) return '';
    if (options.trendDisplayMode !== 'percent') return show(change, true);
    return Number(previous) ? (change / Math.abs(previous)).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }) : tr('n/a');
  });

  let tint = $derived.by(() => {
    if (row?.range && LEVELS[row.range]) return LEVELS[row.range];
    if (!on(options.useColors)) return undefined;
    const steps = numbers(options.rangeValues ?? '[0,30,70,100]');
    const list = colors(options.rangeColors ?? '["0x53a051","0x0877a6","0xf8be34","0xf1813f","0xdc4e41"]');
    const n = options.colorBy === 'trend' ? change : value;
    return isNumber(n) ? list[Math.min(steps.filter((s) => Number(n) > s).length, list.length - 1)] : undefined;
  });
  let block = $derived(tint && options.colorMode === 'block');
  // Splunk transmet la valeur telle qu'il l'affiche, « 4,286 », sous le nom `result`.
  function pick() {
    const click = clickContext(row, data.fields, overTime ? '_time' : field, field);
    const shown = isNumber(value) ? Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: options.numberPrecision ? digits : 2, useGrouping: on(options.useThousandSeparators, true) }) : value;
    // `row.*` y vient de la dernière ligne, même quand la première est affichée.
    if (!overTime) for (const f of data.fields) click.context[`row.${f}`] = [data.rows.at(-1)[f] ?? ''].flat().join(',');
    Object.assign(click.context, { 'click.name2': 'result', 'click.value2': shown }, overTime ? {} : { 'click.name': 'result', 'click.value': shown });
    onselect(click, [field]);
  }
  let good = $derived(change === null || change === 0 ? '' : (change > 0) === (options.trendColorInterpretation !== 'inverse') ? 'up' : 'down');
</script>

{#snippet body()}
  {#if options.beforeLabel}<span>{options.beforeLabel}</span>{/if}
  <strong class="single-result">
    {#if options.unit && options.unitPosition === 'before'}<small>{options.unit}</small>{/if}
    {value === undefined ? '—' : isNumber(value) ? show(value) : value}
    {#if options.unit && options.unitPosition !== 'before'}<small>{options.unit}</small>{/if}
  </strong>
  {#if options.afterLabel}<span>{options.afterLabel}</span>{/if}
  {#if trend}<span class={['sx-trend', block ? '' : good]}>{change > 0 ? '▲' : change < 0 ? '▼' : '='} {trend}</span>{/if}
{/snippet}

<div class="sx-single single-value" class:block style={block ? `background:${tint};color:${inkOn(tint)}` : tint ? `--value:${tint}` : ''}>
  {#if href}<a {href} target={link.outside ? '_blank' : undefined} rel="noreferrer">{@render body()}</a>
  {:else if onselect && row}<button onclick={() => pick()}>{@render body()}</button>
  {:else}<div>{@render body()}</div>{/if}
  {#if overTime && on(options.showSparkline, true)}<Sparkline values={rows.map((r) => Number(r[field]))} width={200} height={28} options={block ? { lineColor: inkOn(tint) } : {}} />{/if}
  {#if options.underLabel}<span class="sx-under">{options.underLabel}</span>{/if}
</div>
