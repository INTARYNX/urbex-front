<script>
  import { confirmed } from '../dialog.js';
  // An open Suite: its current page, or its text to modify.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import Share from '../Share.svelte';
  import Editor from './Editor.svelte';
  import Page from './Page.svelte';
  import { parse, suiteHash } from './page.js';
  import { unwrap, wrap } from './view.js';

  let { app, name, params, module = false, onexpired, onsearch } = $props();

  let view = $state.raw(null);
  let sharing = $state(false);
  let source = $derived(view && unwrap(view.xml));
  let draft = $state(null);
  let address = $state('');
  let error = $state('');
  let saving = $state(false);

  const read = (text) => { try { return { suite: parse(text) }; } catch (e) { return { failure: e }; } };
  let opened = $derived(source === null ? {} : read(source));
  let checked = $derived(draft === null ? {} : read(draft));
  let dirty = $derived(draft !== null && draft !== source);
  let wanted = $derived(params.get('page'));
  let page = $derived(opened.suite && (wanted ? opened.suite.pages.find((p) => p.name === wanted) : opened.suite.pages[0]));

  // Another address closes the editor: the browser has already asked for consent.
  $effect(() => { params; draft = null; });

  async function guard(action) {
    error = '';
    try { await action(); } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  guard(async () => {
    const read = await splunk.getView(app, name);
    if (unwrap(read.xml) === null) throw new Error(tr('“{name}” is a dashboard, not a Suite.', { name }));
    view = read;
  });

  const save = () => guard(async () => {
    saving = true;
    try { view = await splunk.saveView(view, wrap(checked.suite.title || name, draft)); } finally { saving = false; }
    // Stay on the preview page, if it still exists; changing the address closes the editor.
    const next = new URLSearchParams(address).get('page');
    if (address !== String(params) && (!next || opened.suite.pages.some((p) => p.name === next))) location.hash = address;
    else draft = null;
  });
  const cancel = async () => (!dirty || await confirmed(tr('Leave without saving your changes?'))) && (draft = null);
  const remove = async () => await confirmed(tr('Permanently delete “{name}”?', { name: opened.suite?.title || name })) && guard(async () => {
    await splunk.removeView(view);
    draft = null;
    location.hash = 'p=';
  });
</script>

<svelte:window onbeforeunload={(e) => dirty && e.preventDefault()} />

<div class="toolbar">
  {#if !module}<a href="#p=">{tr('Suites')}</a> <span class="muted">›</span>{/if}
  <a href="#{suiteHash(app, name)}">{opened.suite?.title || name}</a>
  {#if !module}<span class="muted">{app}</span>{/if}
  <span class="spacer"></span>
  {#if draft !== null}
    {#if view.acl.removable}<button onclick={remove}>{tr('Delete')}</button>{/if}
    <button onclick={cancel}>{tr('Cancel')}</button>
    <button class="primary" onclick={save} disabled={saving || !dirty || !checked.suite}>{saving ? tr('Saving…') : tr('Save')}</button>
  {:else}
    {#if view?.acl.can_change_perms}<button aria-pressed={sharing} onclick={() => (sharing = !sharing)}>{tr('Share')}</button>{/if}
    {#if view?.acl.can_write}<button onclick={() => { sharing = false; draft = source; }}>{tr('Edit')}</button>{/if}
  {/if}
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if sharing}<Share {view} {onexpired} onclose={() => (sharing = false)} onshared={(v) => { view = v; sharing = false; }} />{/if}

{#if draft !== null}
  <Editor bind:draft bind:address suite={checked.suite} failure={checked.failure} {params} {onexpired} />
{:else if opened.failure}
  <p class="error" role="alert">{opened.failure.message}</p>
{:else if source === null}
  {#if !error}<progress aria-label={tr('Loading')}></progress>{/if}
{:else if !page}
  <p class="error" role="alert">{tr('No page named “{name}”.', { name: wanted })}</p>
{:else}
  <Page {page} {params} {onexpired} {onsearch} />
{/if}
