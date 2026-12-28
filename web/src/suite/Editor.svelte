<script>
  // Le texte d'une Suite et, à côté, sa page telle qu'elle sera. L'aperçu a sa propre adresse : celle du navigateur ne bouge pas.
  import { tr } from '../i18n.js';
  import { tick, untrack } from 'svelte';
  import Page from './Page.svelte';
  import { placeAt, startOf } from './page.js';

  // `suite` : le texte lu, absent s'il est fautif ; `failure` : l'erreur, avec sa ligne.
  let { draft = $bindable(), address = $bindable(), suite, failure, params, onexpired } = $props();

  let area = $state();
  let shown = $state(true);
  // La dernière version juste, prise quand la frappe s'arrête : chaque recherche changée repart.
  let ready = $state.raw(untrack(() => suite));
  $effect(() => {
    const next = suite;
    if (!next || next === untrack(() => ready)) return;
    const timer = setTimeout(() => (ready = next), 800);
    return () => clearTimeout(timer);
  });

  // Chaque page garde les paramètres de sa dernière visite.
  let here = $state.raw(untrack(() => params));
  const visited = new Map();
  let page = $derived(ready && (ready.pages.find((p) => p.name === here.get('page')) ?? ready.pages[0]));
  let asked = $derived(page?.names.filter((n) => !page.inputs.some((i) => i.name === n)) ?? []);

  function visit(next) {
    here = new URLSearchParams(next);
    visited.set(here.get('page') ?? ready?.pages[0].name, String(here));
  }
  $effect(() => { address = String(here); });

  // L'aperçu suit la page et l'onglet où se trouve le curseur, quand ils changent.
  let last = {};
  function follow() {
    const place = placeAt(draft, area.selectionStart);
    if (place.page === last.page && place.tab === last.tab) return;
    // Une page ou un onglet qui vient d'être écrit attend la prochaine version juste.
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
    // Reprendre le focus fait défiler le texte jusqu'au curseur, lignes repliées comprises.
    area.blur();
    area.focus();
  }
  const goToLine = (line) => goTo(draft.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0));

  // Le texte s'ouvre sur la page qui était affichée.
  $effect(() => {
    untrack(() => {
      last = { page: page?.name };
      visit(here);
      if (page) goTo(startOf(draft, page.name));
    });
  });

  $effect(() => { if (ready) untrack(follow); });

  // Un lien ouvre sa page dans l'aperçu, pas dans le navigateur.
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
  const oninput = () => tick().then(follow);
</script>

<div class="toolbar">
  <button aria-pressed={shown} onclick={() => (shown = !shown)}>{tr('Preview')}</button>
  {#if failure}
    <span class="error" role="alert">{failure.message}</span>
    {#if failure.line}<button onclick={() => goToLine(failure.line)}>{tr('Go to the line')}</button>{/if}
  {/if}
</div>
<div class={['up-split', { alone: !shown }]}>
  <textarea class="sx-source" bind:this={area} bind:value={draft} spellcheck="false" aria-label={tr('Suite source')} {oninput} onkeyup={follow} onclick={follow}></textarea>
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
