<script>
  // Un composant de la page et sa recherche, lancée une fois : une autre adresse recrée la page.
  import { tr } from '../i18n.js';
  import { onDestroy, untrack } from 'svelte';
  import * as splunk from '../splunk.js';
  import Chart from '../simplexml/Chart.svelte';
  import Table from '../simplexml/Table.svelte';
  import { RISKY } from '../simplexml/board.svelte.js';
  import { substitute, TOKEN } from '../simplexml/tokens.js';
  import { fillSearch, linkTo } from './page.js';
  import Text from './Text.svelte';

  let { block, range, get, onexpired, onsearch } = $props();

  let query = $state('');
  let progress = $state(0);
  let error = $state('');
  let data = $state.raw(null);
  const controller = new AbortController();
  onDestroy(() => controller.abort());

  async function run() {
    const { signal } = controller;
    try {
      const risky = block.query.match(RISKY)?.[1];
      if (risky) throw new Error(tr('Search held back: it contains the command “{name}”.', { name: risky }));
      query = fillSearch(block.query, get);
      const { sid, job } = await splunk.runSearch(splunk.normalize(query), { earliest: range.earliest, latest: range.latest }, { signal, onProgress: (p) => (progress = p) });
      data = { ...(await splunk.getResults(sid, 1000, signal)), total: job.resultCount };
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }
  if (untrack(() => block.query)) run();

  // Le lien se pose sur la première colonne qu'il cite.
  let href = $derived(block.link && {
    field: [...block.link.matchAll(TOKEN)].find((m) => m[1]?.startsWith('row.'))?.[1].slice(4),
    outside: /^https?:/i.test(block.link),
    of: (row) => linkTo(block.link, (name) => (name.startsWith('row.') ? row[name.slice(4)] : get(name))),
  });
</script>

<section class="card">
  {#if block.title || query}
    <div class="sx-title">
      {#if block.title}<h3>{substitute(block.title, get).text}</h3>{/if}
      {#if query}<button class="link" title={tr('Open in search')} aria-label={tr('Open in search')} onclick={() => onsearch({ query, earliest: range.earliest, latest: range.latest })}>⌕</button>{/if}
    </div>
  {/if}
  {#if block.type === 'text'}<div class="up-text"><Text nodes={block.nodes} {get} /></div>
  {:else if error}<p class="error" role="alert">{error}</p>
  {:else if !data}<progress aria-label={tr('Loading')} value={progress || undefined}></progress>
  {:else if block.type === 'chart'}<Chart {data} options={{ 'charting.chart': block.chart, 'charting.legend.placement': 'bottom' }} />
  {:else}<Table {data} options={{ count: '20' }} formats={[]} total={data.total} {href} />{/if}
</section>
