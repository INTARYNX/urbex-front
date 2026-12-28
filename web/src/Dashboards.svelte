<script>
  import { tr } from './i18n.js';
  import * as splunk from './splunk.js';
  import Classic from './simplexml/Classic.svelte';
  import { blank, slug } from './simplexml/edit.js';
  import { parse } from './simplexml/parse.js';
  import { pageHash } from './suite/page.js';
  import { hasPage } from './suite/pages.js';

  // `current` : « application/nom » du tableau ouvert.
  let { current = $bindable(''), params = $bindable(new URLSearchParams()), onexpired, onsearch, onpage } = $props();

  let views = $state.raw([]);
  let loaded = $state(false);
  let error = $state('');
  let wanted = $state('');
  let visit = $state(0);
  let start = $state(false);

  let opened = $derived(current.includes('/') ? { app: current.slice(0, current.indexOf('/')), name: current.slice(current.indexOf('/') + 1) } : null);
  let mine = $derived(views.filter((v) => v.mine));
  let apps = $derived.by(() => {
    const word = wanted.trim().toLowerCase();
    const kept = views.filter((v) => !v.mine && `${v.app} ${v.name} ${v.title}`.toLowerCase().includes(word));
    return Object.entries(Object.groupBy(kept, (v) => v.app)).sort(([a], [b]) => a.localeCompare(b));
  });

  async function guard(action) {
    error = '';
    try {
      await action();
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  const reload = async () => {
    views = await splunk.listAllViews();
    loaded = true;
  };
  guard(reload);

  /** Crée une vue par fichier .xml choisi, dans l'application « search » de l'utilisateur. */
  async function importFiles(event) {
    const input = event.currentTarget;
    const files = [...input.files];
    await guard(async () => {
      let name;
      for (const file of files) {
        const xml = await file.text();
        try { parse(xml); } catch (e) { throw new Error(tr('{name}: {value}', { name: file.name, value: e.message })); }
        name = file.name.replace(/\.xml$/i, '').normalize('NFD').replace(/[^\w-]+/g, '_');
        await splunk.createView(name, xml);
      }
      if (files.length === 1) open('search', name);
    });
    input.value = '';
    if (!error) await guard(reload);
  }

  function open(app, name, next = new URLSearchParams(), edit = false) {
    start = edit;
    params = next;
    current = `${app}/${name}`;
    visit++;
  }

  function navigate({ app, name, params: next, blank: aside }) {
    if (!aside) {
      // Une entrée d'historique de plus : le retour revient à ce tableau.
      history.pushState(null, '');
      return open(app, name, next);
    }
    const hash = new URLSearchParams(next);
    if (name !== 'search') hash.set('d', `${app}/${name}`);
    window.open(`${location.pathname}#${hash}`, '_blank');
  }

  /** Le lien d'un tableau nomme une page comme il nommerait une vue ; une vue du même nom passe avant. */
  function absent() {
    if (!hasPage(opened.name)) return false;
    onpage(pageHash(opened.name, params));
    return true;
  }

  function createNew() {
    const title = prompt(tr('Dashboard name'))?.trim();
    if (!title) return;
    guard(async () => {
      const name = slug(title);
      await splunk.createView(name, blank(title));
      open('search', name, undefined, true);
    });
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if opened}
  {#key `${current} ${visit}`}
    <Classic {...opened} {params} {start} {onexpired} {onsearch} onparams={(p) => (params = p)} onnavigate={navigate} onabsent={absent} onback={() => { current = ''; params = new URLSearchParams(); guard(reload); }} />
  {/key}
{:else}
  <div class="toolbar">
    <h2>{tr('Dashboards')}</h2><button class="primary" onclick={createNew}>{tr('New')}</button>
    <label class="button">{tr('Import an XML file')}<input type="file" accept=".xml" multiple onchange={importFiles} /></label>
  </div>
  {#if !loaded}
    {#if !error}<progress aria-label={tr('Loading')}></progress>{/if}
  {:else}
    <ul class="dash-list">
      {#each mine as v (`${v.app}/${v.name}`)}
        <li><button class="card" onclick={() => open(v.app, v.name)}><strong>{v.title}</strong><span class="muted">{v.app}</span></button></li>
      {:else}
        <li class="muted">{tr('No dashboards of yours. Create one, or add a result to one from the search page.')}</li>
      {/each}
    </ul>
    <div class="toolbar">
      <h2>{tr('App dashboards')}</h2><span class="muted">{views.length - mine.length}</span>
      <input type="search" placeholder={tr('Find')} aria-label={tr('Find a dashboard')} bind:value={wanted} />
    </div>
    {#each apps as [app, items] (app)}
      <details class="card" open={!!wanted || apps.length < 4}>
        <summary><strong>{app}</strong> <span class="muted">{items.length}</span></summary>
        <ul class="view-list">
          {#each items as v (`${v.owner}/${v.name}`)}<li><button class="link" title={v.name} onclick={() => open(app, v.name)}>{v.title}</button></li>{/each}
        </ul>
      </details>
    {:else}
      <p class="muted">{tr('No dashboards. Install an app in etc/apps, or import a Simple XML file.')}</p>
    {/each}
    <p class="muted">{tr('Trial:')} <a href="#p=">{tr('Suites')}</a></p>
  {/if}
{/if}
