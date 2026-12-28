<script>
  import { tr } from '../i18n.js';
  import { fmtTime } from '../format.js';
  import { clickContext, inkOn, isNumber, numberText, on, painter } from './format.js';
  import Pages from './Pages.svelte';
  import Sparkline from './Sparkline.svelte';

  /** `renderers` : dessins de cellules venus d'un script ; `onrender` : le tableau vient de changer. */
  let { data, options, formats, only = [], total, onselect, href, renderers = [], onrender } = $props();

  let page = $state(0);
  let sort = $state(null);

  let fields = $derived(only.length ? only.filter((f) => data.fields.includes(f)) : data.fields.filter((f) => !f.startsWith('_') || f === '_time' || f === '_raw'));
  let size = $derived(Math.max(1, Number(options.count) || Number(options.rowCount) || 10));
  const values = (f) => data.rows.map((r) => r[f]).filter((v) => v !== undefined && !Array.isArray(v));
  let columns = $derived(fields.map((f) => {
    const mine = (type) => formats.findLast((x) => x.type === type && x.field === f) ?? formats.findLast((x) => x.type === type && !x.field);
    const list = values(f);
    const paint = mine('color');
    return {
      name: f, numeric: list.length > 0 && list.every(isNumber),
      paint: paint ? safe(() => painter(paint, list)) : null,
      number: mine('number')?.options, spark: mine('sparkline')?.options ?? {},
    };
  }));
  let sorted = $derived.by(() => {
    if (!sort) return data.rows;
    const [f, way] = sort;
    const key = (r) => [r[f] ?? ''].flat()[0];
    return [...data.rows].sort((a, b) => way * (isNumber(key(a)) && isNumber(key(b)) ? key(a) - key(b) : String(key(a)).localeCompare(String(key(b)), 'fr')));
  });
  let pages = $derived(Math.ceil(data.rows.length / size));
  let current = $derived(Math.min(page, Math.max(0, pages - 1)));
  let rows = $derived(sorted.slice(current * size, (current + 1) * size));

  let overlay = $derived.by(() => {
    if (!/^(heatmap|highlow)$/.test(options.dataOverlayMode ?? '')) return null;
    const all = columns.filter((c) => c.numeric).flatMap((c) => values(c.name).map(Number));
    return { mode: options.dataOverlayMode, min: Math.min(...all), max: Math.max(...all) };
  });
  const sum = (f) => values(f).filter(isNumber).reduce((s, v) => s + Number(v), 0);

  function safe(f) {
    try { return f(); } catch { return null; }
  }
  /** Le script reçoit une cellule vide, enveloppée comme jQuery le fait. */
  function draw(td, { by, cell }) {
    const cellOf = window.jQuery(td);
    by.setup(cellOf, cell);
    return () => by.teardown?.(cellOf, cell);
  }
  const isSpark = (v) => Array.isArray(v) && v[0] === '##__SPARKLINE__##';

  function style(c, v) {
    const fixed = c.paint?.(Array.isArray(v) ? v[0] : v);
    if (fixed) return `background:${fixed};color:${inkOn(fixed)}`;
    if (!overlay || !c.numeric || !isNumber(v)) return '';
    const n = Number(v);
    if (overlay.mode === 'heatmap') return `background:color-mix(in srgb, var(--critical) ${Math.round((70 * (n - overlay.min)) / (overlay.max - overlay.min || 1))}%, transparent)`;
    return n === overlay.max ? 'background:color-mix(in srgb, var(--critical) 45%, transparent)' : n === overlay.min ? 'background:color-mix(in srgb, var(--series-1) 45%, transparent)' : '';
  }
  const shown = (c, v) => (c.name === '_time' && v ? (Number.isNaN(Date.parse(v)) ? v : fmtTime(v)) : c.number ? numberText(v, c.number) : v);

  // `href` : adresse d'une ligne, portée par une seule cellule et étendue à la ligne par le style.
  let linked = $derived(href && (columns.find((c) => c.name === href.field) ?? columns[0]));

  const drawn = (row, c, index) => {
    if (!renderers.length) return null;
    const cell = { field: c.name, value: row[c.name] ?? null, index, columnType: c.numeric ? 'number' : 'string' };
    const by = renderers.find((r) => safe(() => r.canRender(cell)));
    return by && { by, cell };
  };
  $effect(() => {
    rows;
    columns;
    renderers;
    onrender?.();
  });

  function pick(row, c) {
    onselect(clickContext(row, data.fields, fields[0], c.name, { iso: true }), [c.name]);
  }
</script>

{#if !data.rows.length}
  <p class="muted">{tr('No results.')}</p>
{:else}
  <div class="scroll sx-table" class:clickable={onselect} class:nowrap={options.wrap !== undefined && !on(options.wrap)}>
    <table>
      <thead>
        <tr>
          {#if on(options.rowNumbers)}<th class="num"></th>{/if}
          {#each columns as c}
            <th class:num={c.numeric} aria-sort={sort?.[0] === c.name ? (sort[1] > 0 ? 'ascending' : 'descending') : undefined}>
              <button onclick={() => (sort = [c.name, sort?.[0] === c.name ? -sort[1] : 1])}>{c.name}{sort?.[0] === c.name ? (sort[1] > 0 ? ' ↑' : ' ↓') : ''}</button>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, i}
          <tr class:linked>
            {#if on(options.rowNumbers)}<td class="num muted">{current * size + i + 1}</td>{/if}
            {#each columns as c}
              {@const v = row[c.name]}
              {@const own = drawn(row, c, columns.indexOf(c))}
              {#if own}
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                {#key own}<td {@attach (td) => draw(td, own)} onclick={onselect && (() => pick(row, c))}></td>{/key}
              {:else}
              <td class:num={c.numeric} style={style(c, v)}>
                {#snippet body()}
                  {#if isSpark(v)}<Sparkline values={v.slice(1).map(Number)} options={c.spark} />
                  {:else if Array.isArray(v)}{#each v as one}<div>{one}</div>{/each}
                  {:else}{shown(c, v) ?? ''}{/if}
                {/snippet}
                {#if c === linked && href.of(row)}<a href={href.of(row)} {...href.outside ? { target: '_blank', rel: 'noopener noreferrer' } : {}}>{@render body()}</a>
                {:else if onselect}<button onclick={() => pick(row, c)}>{@render body()}</button>{:else}{@render body()}{/if}
              </td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
      {#if on(options.totalsRow) || on(options.percentagesRow)}
        <tfoot>
          {#if on(options.totalsRow)}<tr>{#if on(options.rowNumbers)}<td></td>{/if}{#each columns as c, i}<td class:num={c.numeric}>{c.numeric && c.name !== '_time' ? numberText(sum(c.name), { precision: Number.isInteger(sum(c.name)) ? 0 : 2 }) : i ? '' : 'Total'}</td>{/each}</tr>{/if}
          {#if on(options.percentagesRow)}
            {@const all = columns.filter((c) => c.numeric).reduce((s, c) => s + sum(c.name), 0)}
            <tr>{#if on(options.rowNumbers)}<td></td>{/if}{#each columns as c, i}<td class:num={c.numeric}>{c.numeric && all ? `${numberText((100 * sum(c.name)) / all, { precision: 1 })} %` : i ? '' : 'Part'}</td>{/each}</tr>
          {/if}
        </tfoot>
      {/if}
    </table>
  </div>
  <Pages {current} {size} count={data.rows.length} {total} onpage={(n) => (page = n)} />
{/if}
