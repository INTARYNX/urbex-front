<script>
  import { typed } from '../dialog.js';
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { slug } from '../simplexml/edit.js';
  import { suiteHash } from './page.js';
  import starter from './starter.upl?raw';
  import Suite from './Suite.svelte';
  import { wrap } from './view.js';

  // `hash`: "p=application/suite&page=name&parameter=value".
  let { hash, module = false, onexpired, onsearch } = $props();

  let params = $derived(new URLSearchParams(hash));
  let path = $derived(params.get('p') ?? '');
  let opened = $derived(path.includes('/') ? { app: path.slice(0, path.indexOf('/')), name: path.slice(path.indexOf('/') + 1) } : null);

  let suites = $state.raw(null);
  let error = $state('');

  async function guard(action) {
    error = '';
    try { await action(); } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  $effect(() => {
    if (!opened) guard(async () => (suites = await splunk.listSuites()));
  });

  async function createNew() {
    const title = (await typed(tr('Suite name')))?.replace(/["$]/g, '').trim();
    if (!title) return;
    guard(async () => {
      const name = slug(title);
      await splunk.createView(name, wrap(title, starter.replace('TITLE', () => title)));
      location.hash = suiteHash('search', name);
    });
  }
</script>

{#if opened}
  {#key path}<Suite {...opened} {module} {params} {onexpired} {onsearch} />{/key}
{:else}
  <div class="toolbar"><h2>{tr('Suites')}</h2><button class="primary" onclick={createNew}>{tr('New')}</button></div>
  <p class="muted">{tr('A Suite is a set of linked pages: each search feeds a table or a chart, and a click opens another page.')}</p>
  {#if error}<p class="error" role="alert">{error}</p>
  {:else if !suites}<progress aria-label={tr('Loading')}></progress>
  {:else}
    <ul class="dash-list">
      {#each suites as s (`${s.owner}/${s.app}/${s.name}/${s.mine}`)}
        <li><a class="card" href="#{suiteHash(s.app, s.name)}"><strong>{s.title}</strong><span class="muted">{s.app}{s.mine ? '' : ` · ${s.owner && s.owner !== 'nobody' ? tr('shared by {name}', { name: s.owner }) : tr('shared')}`}</span></a></li>
      {:else}
        <li class="muted">{tr('No Suites yet. A new one starts with three linked pages to adapt.')}</li>
      {/each}
    </ul>
  {/if}
{/if}
