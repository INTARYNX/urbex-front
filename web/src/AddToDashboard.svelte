<script>
  import { locale, tr } from './i18n.js';
  import * as splunk from './splunk.js';
  import { blank, slug, withPanel } from './simplexml/edit.js';
  import { TYPES } from './simplexml/options.js';

  // search : { query, earliest, latest, kind } de la dernière recherche exécutée ; `title` et `type` proposent le panneau.
  let { search, onopen } = $props();

  let open = $state(false);
  let list = $state.raw([]);
  let target = $state('');
  let newTitle = $state(tr('My dashboard'));
  let title = $state('');
  let type = $state('chart');
  let beside = $state(false);
  let busy = $state(false);
  let error = $state('');
  let saved = $state.raw(null);

  const key = (v) => `${v.app}/${v.name}`;

  async function show() {
    error = '';
    saved = null;
    title = search.title ?? search.query;
    type = search.type ?? (search.kind === 'events' ? 'event' : 'chart');
    try {
      list = (await splunk.listAllViews()).filter((v) => v.writable).sort((a, b) => b.mine - a.mine || a.title.localeCompare(b.title, locale));
      target = list[0]?.mine ? key(list[0]) : '';
      open = true;
    } catch (e) {
      error = e.message;
    }
  }

  async function submit(event) {
    event.preventDefault();
    busy = true;
    error = '';
    // Des événements se comptent pour donner une courbe ou un nombre.
    const counting = { chart: ' | timechart count', single: ' | stats count' }[type];
    const query = search.kind === 'events' && counting ? search.query + counting : search.query;
    // « $ » introduit un jeton : il se double.
    const plain = (text) => text.replaceAll('$', () => '$$');
    const settings = { title: plain(title), query: plain(query), earliest: search.earliest, latest: search.latest };
    try {
      if (target) {
        const { app, name, title: label } = list.find((v) => key(v) === target);
        const view = await splunk.getView(app, name);
        await splunk.saveView(view, withPanel(view.xml, type, settings, beside));
        saved = { name: target, title: label };
      } else {
        const name = slug(newTitle);
        await splunk.createView(name, withPanel(blank(newTitle.trim()), type, settings));
        saved = { name: `search/${name}`, title: newTitle.trim() };
      }
      open = false;
    } catch (e) {
      error = e.message;
    }
    busy = false;
  }
</script>

{#if !open}
  <button onclick={show}>{tr('Add to a dashboard')}</button>
  {#if saved}<span role="status">{tr('Added to')} <button class="link" onclick={() => onopen(saved.name)}>{saved.title}</button></span>{/if}
{:else}
  <form class="card inline-form" onsubmit={submit}>
    <label>{tr('Dashboard')}
      <select bind:value={target}>
        {#each list as d}<option value={key(d)}>{d.title}{d.mine ? '' : ` (${d.app})`}</option>{/each}
        <option value="">{tr('New…')}</option>
      </select>
    </label>
    {#if !target}<label>{tr('Name')} <input bind:value={newTitle} required /></label>{/if}
    <label class="grow">{tr('Panel title')} <input bind:value={title} required /></label>
    <label>{tr('Display')}
      <select bind:value={type}>
        {#each search.kind === 'events' ? ['event', 'chart', 'single'] : ['chart', 'table', 'single'] as t}<option value={t}>{TYPES[t]}</option>{/each}
      </select>
    </label>
    {#if target}<label>{tr('Position')} <select bind:value={beside}><option value={false}>{tr('On a new row')}</option><option value={true}>{tr('Next to the last panel')}</option></select></label>{/if}
    <button class="primary" disabled={busy}>{tr('Save')}</button>
    <button type="button" onclick={() => (open = false)}>{tr('Close')}</button>
  </form>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
