<script>
  // Un composant de la page et sa recherche, lancée une fois : une autre adresse recrée la page.
  import { tr } from '../i18n.js';
  import { onDestroy, untrack } from 'svelte';
  import * as splunk from '../splunk.js';
  import Extension from '../extension/Extension.svelte';
  import Chart from '../simplexml/Chart.svelte';
  import MapView from '../simplexml/Map.svelte';
  import Single from '../simplexml/Single.svelte';
  import Table from '../simplexml/Table.svelte';
  import { substitute, TOKEN } from '../simplexml/tokens.js';
  import List from './List.svelte';
  import { linkTo } from './page.js';
  import { prepare, results } from './run.js';
  import Text from './Text.svelte';
  import Write from './Write.svelte';

  let { block, range, get, say, defaults, onexpired, onsearch, written, onwritten, onset } = $props();

  let query = $state('');
  let progress = $state(0);
  let error = $state('');
  let data = $state.raw(null);
  const controller = new AbortController();
  onDestroy(() => controller.abort());

  async function run() {
    const { signal } = controller;
    try {
      query = prepare(block.query, get, defaults);
      data = await results(query, range, { signal, onProgress: (p) => (progress = p) });
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }
  if (untrack(() => block.query && block.type !== 'write')) run();

  // Le lien se pose sur la première colonne qu'il cite.
  let href = $derived(block.link && {
    field: [...block.link.matchAll(TOKEN)].find((m) => m[1]?.startsWith('row.'))?.[1].slice(4),
    outside: /^https?:/i.test(block.link),
    of: (row) => linkTo(block.link, (name) => (name.startsWith('row.') ? row[name.slice(4)] : get(name))),
  });

  // Une extension suit le lien de la ligne choisie.
  function follow(row) {
    const to = href?.of(row);
    if (!to) return;
    if (href.outside) window.open(to, '_blank', 'noopener,noreferrer');
    else location.hash = to;
  }

  let single = $derived.by(() => {
    const { levels, unit, caption } = block;
    return {
    ...(unit && { unit }), ...(caption && { underLabel: caption }),
    ...(levels && { useColors: '1', colorMode: 'block', rangeValues: JSON.stringify(levels.steps), rangeColors: JSON.stringify(levels.colors), trendColorInterpretation: levels.down ? 'standard' : 'inverse' }),
    };
  });
</script>

<section class="card">
  {#if block.title || (query && onsearch)}
    <div class="sx-title">
      {#if block.title}<h3>{substitute(block.title, say).text}</h3>{/if}
      {#if query && onsearch}<button class="link" title={tr('Open in search')} aria-label={tr('Open in search')} onclick={() => onsearch({ query, earliest: range.earliest, latest: range.latest })}>⌕</button>{/if}
    </div>
  {/if}
  {#if block.type === 'text'}<div class="up-text"><Text nodes={block.nodes} {get} {say} /></div>
  {:else if block.type === 'write'}<Write {block} {range} {get} {defaults} {written} {onexpired} {onwritten} />
  {:else if error}<p class="error" role="alert">{error}</p>
  {:else if !data}<progress aria-label={tr('Loading')} value={progress || undefined}></progress>
  {:else if block.type === 'chart'}<Chart {data} options={{ 'charting.chart': block.chart, 'charting.legend.placement': 'bottom' }} />
  {:else if block.type === 'single'}<Single {data} options={single} link={href} />
  {:else if block.type === 'map'}<MapView {data} link={href} />
  {:else if block.type === 'extension'}
    <Extension id={block.extension} title={block.title} {data} height={block.height} onpick={follow} {onset}
      options={Object.fromEntries(block.options.map(([k, v]) => [k, substitute(v, (n) => [get(n) ?? ''].flat().join(',')).text]))}
      tokens={Object.fromEntries(block.sets.map((n) => [n, [get(n) ?? ''].flat().join(',')]))}>
      {#snippet missing()}<p class="error" role="alert">{tr('No extension “{name}” on this server.', { name: block.extension })}</p><Table {data} options={{ count: '20' }} formats={[]} total={data.total} {href} />{/snippet}
    </Extension>
  {:else if block.type === 'list'}<List {data} total={data.total} {href} />
  {:else}<Table {data} options={{ count: '20' }} formats={[]} total={data.total} {href} />{/if}
</section>
