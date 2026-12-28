<script>
  // Une Suite ouverte : sa page en cours, ou son texte à modifier.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import Page from './Page.svelte';
  import { parse, suiteHash } from './page.js';
  import { unwrap, wrap } from './view.js';

  let { app, name, params, onexpired, onsearch } = $props();

  let source = $state(null);
  let draft = $state(null);
  let error = $state('');
  let saving = $state(false);

  const read = (text) => { try { return { suite: parse(text) }; } catch (e) { return { failure: e.message }; } };
  let opened = $derived(source === null ? {} : read(source));
  let checked = $derived(draft === null ? {} : read(draft));
  let dirty = $derived(draft !== null && draft !== source);
  let wanted = $derived(params.get('page'));
  let page = $derived(opened.suite && (wanted ? opened.suite.pages.find((p) => p.name === wanted) : opened.suite.pages[0]));

  // Une autre adresse referme l'éditeur : le navigateur a déjà demandé l'accord.
  $effect(() => { params; draft = null; });

  async function guard(action) {
    error = '';
    try { await action(); } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  guard(async () => {
    const text = unwrap(await splunk.getView(app, name));
    if (text === null) throw new Error(tr('“{name}” is a dashboard, not a Suite.', { name }));
    source = text;
  });

  const save = () => guard(async () => {
    saving = true;
    try { await splunk.saveView(app, name, wrap(checked.suite.title || name, draft)); } finally { saving = false; }
    source = draft;
    draft = null;
  });
  const cancel = () => (!dirty || confirm(tr('Leave without saving your changes?'))) && (draft = null);
  const remove = () => confirm(tr('Permanently delete “{name}”?', { name: opened.suite?.title || name })) && guard(async () => {
    await splunk.removeView(app, name);
    draft = null;
    location.hash = 'p=';
  });
</script>

<svelte:window onbeforeunload={(e) => dirty && e.preventDefault()} />

<div class="toolbar">
  <a href="#p=">{tr('Suites')}</a> <span class="muted">›</span>
  <a href="#{suiteHash(app, name)}">{opened.suite?.title || name}</a>
  <span class="muted">{app}</span>
  <span class="spacer"></span>
  {#if draft !== null}
    <button onclick={remove}>{tr('Delete')}</button>
    <button onclick={cancel}>{tr('Cancel')}</button>
    <button class="primary" onclick={save} disabled={saving || !dirty || !checked.suite}>{saving ? tr('Saving…') : tr('Save')}</button>
  {:else}
    <button disabled={source === null} onclick={() => (draft = source)}>{tr('Edit')}</button>
  {/if}
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if draft !== null}
  {#if checked.failure}<p class="error" role="alert">{checked.failure}</p>{/if}
  <textarea class="sx-source" bind:value={draft} spellcheck="false" aria-label={tr('Suite source')}></textarea>
{:else if opened.failure}
  <p class="error" role="alert">{opened.failure}</p>
{:else if source === null}
  {#if !error}<progress aria-label={tr('Loading')}></progress>{/if}
{:else if !page}
  <p class="error" role="alert">{tr('No page named “{name}”.', { name: wanted })}</p>
{:else}
  <Page {page} {params} {onexpired} {onsearch} />
{/if}
