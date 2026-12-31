<script>
  import { confirmed } from '../dialog.js';
  import { untrack } from 'svelte';
  // Opens a classic dashboard of the server: reading, visual editing, source.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { addInput, addRow, insert, moveTo, newVisual, nodeAt, pathOf, write } from './edit.js';
  import Inspector from './Inspector.svelte';
  import { INPUT_TYPES, TYPES } from './options.js';
  import { parse } from './parse.js';
  import Share from '../Share.svelte';
  import { unwrap } from '../suite/view.js';
  import View from './View.svelte';

  let { app, name, params, start = false, module = false, onparams, onback, onnavigate, onsuite, onsearch, onexpired } = $props();

  let source = $state.raw(null);
  let sharing = $state(false);
  let xml = $derived(source?.xml ?? null);
  let user = $state('');
  let error = $state('');
  let view = $state();

  // Editing: `draft` is the current text, `path` the place of the chosen element.
  let draft = $state(null);
  let path = $state.raw(null);
  let past = $state.raw([]);
  let future = $state.raw([]);
  let sourced = $state(false);
  let saving = $state(false);
  let dragged = $state.raw(null);
  let area = $state();
  let held = $state(0);
  const finished = new Map();

  let editing = $derived(draft !== null);
  let dirty = $derived(editing && draft !== xml);
  let opened = $derived.by(() => {
    if (xml === null) return {};
    try { return { model: parse(draft ?? xml, { edit: editing }) }; } catch (e) { return { failure: e.message }; }
  });
  let selected = $derived(editing && opened.model ? nodeAt(opened.model.doc, path) ?? null : null);

  async function guard(action) {
    error = '';
    try { await action(); } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  guard(async () => {
    const [read, me] = await Promise.all([splunk.getView(app, name), splunk.currentUser()]);
    if (unwrap(read.xml) !== null) return onsuite();
    [source, user] = [read, me];
    if (start) begin();
  });

  function begin() {
    sharing = false;
    draft = xml;
    past = future = [];
    path = null;
    sourced = !opened.model;
  }
  async function leave() {
    if (dirty && !(await confirmed(tr('Leave without saving your changes?')))) return;
    draft = null;
    sourced = false;
  }

  /** Applies a change to the document. What `f` returns becomes the chosen element; `false`: nothing changed. */
  function change(f) {
    const { doc } = opened.model;
    const before = draft;
    const result = f();
    if (result === false) return;
    const target = result === null ? null : result?.matches?.('panel, input, panel > *') ? result : selected;
    const next = write(doc, before);
    // The height is kept while the panels redraw, so as not to lose one's place.
    held = area?.offsetHeight ?? 0;
    setTimeout(() => (held = 0), 1200);
    path = target && doc.contains(target) ? pathOf(target) : null;
    if (next === before) return;
    // A modified input starts again from its default value, not from the one already chosen.
    if (target?.tagName === 'input') {
      const token = `form.${target.getAttribute('token')}`;
      onparams(new URLSearchParams([...params].filter(([k]) => k !== token && !k.startsWith(`${token}.`))));
    }
    past = [...past.slice(-99), before];
    future = [];
    draft = next;
  }
  function travel(from, to) {
    const next = from.at(-1);
    if (next === undefined) return [from, to];
    const now = draft;
    draft = next;
    path = null;
    return [from.slice(0, -1), [...to, now]];
  }
  const undo = () => ([past, future] = travel(past, future));
  const redo = () => ([future, past] = travel(future, past));

  function add(what, type) {
    const { doc } = opened.model;
    change(() => {
      if (what === 'input') return addInput(doc, type, INPUT_TYPES[type]);
      const node = newVisual(doc, type, { query: type === 'html' ? '' : 'index=* | timechart count' });
      return what === 'panel' ? (addRow(doc, node), node) : insert(selected, node);
    });
  }
  const edit = {
    get selected() { return selected; },
    get dragged() { return dragged; },
    select: (node) => (path = node ? pathOf(node) : null),
    drag: (node) => (dragged = node),
    drop: (node, side) => dragged && change(() => moveTo(dragged, node.parentElement, side === 'before' ? node : node.nextElementSibling)),
  };

  const save = () => guard(async () => {
    parse(draft);
    saving = true;
    try { source = await splunk.saveView(source, draft); } finally { saving = false; }
    draft = null;
    sourced = false;
  });
  const remove = async () => await confirmed(tr('Permanently delete “{name}”?', { name: opened.model?.title || name })) && guard(async () => {
    await splunk.removeView(source);
    onback();
  });

  // Automatic refresh chosen by the reader, kept in this browser for each dashboard.
  const kept = untrack(() => `urbex-refresh:${app}/${name}`);
  let every = $state(localStorage.getItem(kept) ?? '');
  const CHOICES = [[5, '5 s'], [10, '10 s'], [30, '30 s'], [60, '1 min'], [300, '5 min']];
  function choose(value) {
    every = value;
    if (value) localStorage.setItem(kept, value);
    else localStorage.removeItem(kept);
  }
  function refresh() {
    finished.clear();
    view.refresh();
  }
  function onkeydown(event) {
    if (!editing || sourced || !(event.ctrlKey || event.metaKey) || event.target.matches('input, textarea')) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      (key === 'y' || event.shiftKey ? redo : undo)();
    }
  }
</script>

<svelte:window {onkeydown} onbeforeunload={(e) => dirty && e.preventDefault()} />

<div class={['toolbar', { 'ed-bar': editing }]}>
  {#if !module}<button onclick={async () => (!dirty || await confirmed(tr('Leave without saving your changes?'))) && onback()}>← {tr('List')}</button>{/if}
  {#if !opened.model?.hideTitle || editing}{#key opened.model}<div class="sx-frame"><div class="dashboard-header"><h2 class="dashboard-title">{opened.model?.title || name}</h2></div></div>{/key}{/if}
  {#if !module}<span class="muted">{app}</span>{/if}
  <span class="spacer"></span>
  {#if editing}
    {#if !sourced}
      <button onclick={undo} disabled={!past.length}>{tr('Undo')}</button>
      <button onclick={redo} disabled={!future.length}>{tr('Redo')}</button>
    {/if}
    <button aria-pressed={sourced} disabled={sourced && !opened.model} onclick={() => { sourced = !sourced; path = null; }}>{sourced ? tr('Visual editor') : tr('Source')}</button>
    {#if source.acl.removable}<button onclick={remove}>{tr('Delete')}</button>{/if}
    <button onclick={leave}>{tr('Cancel')}</button>
    <button class="primary" onclick={save} disabled={saving || !dirty}>{saving ? tr('Saving…') : tr('Save')}</button>
  {:else}
    {#if opened.model}<button onclick={refresh}>{tr('Refresh')}</button>
      <select aria-label={tr('Automatic refresh')} title={tr('Automatic refresh')} value={every} onchange={(e) => choose(e.currentTarget.value)}>
        <option value="">{tr('Auto: as designed')}</option>
        <option value="0">{tr('Auto: off')}</option>
        {#each CHOICES as [seconds, label]}<option value={String(seconds)}>{label}</option>{/each}
      </select>{/if}
    {#if source?.acl.can_change_perms}<button aria-pressed={sharing} onclick={() => (sharing = !sharing)}>{tr('Share')}</button>{/if}
    {#if source?.acl.can_write}<button onclick={begin}>{tr('Edit')}</button>{/if}
  {/if}
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if sharing}<Share view={source} {onexpired} onclose={() => (sharing = false)} onshared={(v) => { source = v; sharing = false; }} />{/if}

{#snippet board()}
  {#key opened.model}
    <View bind:this={view} every={every === '' ? null : Number(every)} model={opened.model} {app} {name} {user} {params} {finished} edit={editing ? edit : undefined} {onparams} {onnavigate} {onsearch} {onexpired} />
  {/key}
{/snippet}

{#if sourced}
  {#if opened.failure}<p class="error" role="alert">{opened.failure}</p>{/if}
  <textarea class="sx-source" value={draft} onchange={(e) => { past = [...past, draft]; future = []; draft = e.currentTarget.value; }} spellcheck="false" aria-label={tr('Simple XML source')}></textarea>
{:else if opened.failure}
  <p class="error" role="alert">{opened.failure}</p>
{:else if opened.model && editing}
  <div class="ed-layout">
    <div bind:this={area} style:min-height={held ? `${held}px` : undefined}>
      {@render board()}
      <div class="ed-buttons ed-add">{#each Object.entries(TYPES) as [t, label]}<button onclick={() => add('panel', t)}>+ {label}</button>{/each}</div>
    </div>
    <aside class="card ed-side" aria-label={tr('Settings')}>
      <Inspector doc={opened.model.doc} node={selected} {change} {add} select={edit.select} />
    </aside>
  </div>
{:else if opened.model}
  {@render board()}
{:else if !error}
  <progress aria-label={tr('Loading')}></progress>
{/if}
