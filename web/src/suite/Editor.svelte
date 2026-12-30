<script>
  // The text of a Suite and, beside it, its page as it will be. The preview has its own address: that of the browser does not move.
  import { tr } from '../i18n.js';
  import { untrack } from 'svelte';
  import Page from './Page.svelte';
  import { placeAt, startOf } from './page.js';
  import Source from './Source.svelte';

  // `suite`: the read text, absent if it is faulty; `failure`: the error, with its line.
  let { draft = $bindable(), address = $bindable(), suite, failure, params, onexpired } = $props();

  let area = $state();
  let shown = $state(true);
  // The last correct version, taken when typing stops: each changed search starts again.
  let ready = $state.raw(untrack(() => suite));
  $effect(() => {
    const next = suite;
    if (!next || next === untrack(() => ready)) return;
    const timer = setTimeout(() => (ready = next), 800);
    return () => clearTimeout(timer);
  });

  // Each page keeps the parameters of its last visit.
  let here = $state.raw(untrack(() => params));
  const visited = new Map();
  let page = $derived(ready && (ready.pages.find((p) => p.name === here.get('page')) ?? ready.pages[0]));
  let asked = $derived(page?.names.filter((n) => !page.inputs.some((i) => i.name === n)) ?? []);

  function visit(next) {
    here = new URLSearchParams(next);
    visited.set(here.get('page') ?? ready?.pages[0].name, String(here));
  }
  $effect(() => { address = String(here); });

  // The preview follows the page and the tab where the cursor is, when they change.
  let last = {};
  function follow() {
    const place = placeAt(draft, area.selectionStart);
    if (place.page === last.page && place.tab === last.tab) return;
    // A page or a tab that has just been written waits for the next correct version.
    const target = ready?.pages.find((p) => p.name === place.page);
    if (!target || (place.tab && !target.tabs.some((t) => t.name === place.tab))) return;
    const moved = place.page !== last.page;
    last = place;
    let next = new URLSearchParams(here);
    if (moved && target !== page) {
      next = new URLSearchParams(visited.get(target.name) ?? [['p', here.get('p')], ['page', target.name], ...['earliest', 'latest'].filter((k) => here.get(k)).map((k) => [k, here.get(k)])]);
    }
    if (place.tab) next.set('tab', place.tab);
    if (String(next) !== String(here)) visit(next);
  }

  function goTo(at) {
    area.setSelectionRange(at, at);
    // Taking the focus back scrolls the text to the cursor, folded lines included.
    area.blur();
    area.focus();
  }
  const goToLine = (line) => goTo(draft.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0));

  // The text opens on the page that was displayed.
  $effect(() => {
    untrack(() => {
      last = { page: page?.name };
      visit(here);
      if (page) goTo(startOf(draft, page.name));
    });
  });

  $effect(() => { if (ready) untrack(follow); });

  // A link opens its page in the preview, not in the browser.
  function onclick(event) {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    visit(link.getAttribute('href').slice(1));
  }
  function setValue(name, value) {
    const next = new URLSearchParams(here);
    if (value) next.set(name, value); else next.delete(name);
    visit(next);
  }
</script>

<div class="toolbar">
  <button aria-pressed={shown} onclick={() => (shown = !shown)}>{tr('Preview')}</button>
  {#if failure}
    <span class="error" role="alert">{failure.message}</span>
    {#if failure.line}<button onclick={() => goToLine(failure.line)}>{tr('Go to the line')}</button>{/if}
  {/if}
</div>
<div class={['up-split', { alone: !shown }]}>
  <Source bind:value={draft} bind:area pages={ready?.pages} onmove={follow} />
  {#if shown}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <section class={['up-preview', { stale: failure }]} aria-label={tr('Preview')} {onclick}>
      {#if page}
        {#if asked.length}
          <div class="sx-inputs up-asked">
            <span class="muted">{tr('Values to try:')}</span>
            {#each asked as n (n)}<label>{n} <input value={here.get(n) ?? ''} onchange={(e) => setValue(n, e.currentTarget.value.trim())} /></label>{/each}
          </div>
        {/if}
        <Page {page} params={here} quiet {onexpired} onnavigate={visit} />
      {:else}
        <p class="muted">{tr('The preview appears once the text is correct.')}</p>
      {/if}
    </section>
  {/if}
</div>
