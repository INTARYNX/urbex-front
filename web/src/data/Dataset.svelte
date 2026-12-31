<script>
  import { confirmed } from '../dialog.js';
  // A dataset: its sets on the left, and the content or the explorer of the chosen one.
  import { tr } from '../i18n.js';
  import { fmt } from '../format.js';
  import TimeRange from '../TimeRange.svelte';
  import { edit, remove, rows } from './api.js';
  import Content from './Content.svelte';
  import Explorer from './Explorer.svelte';
  import { addSubset, dataset, removeDataset, tree } from './model.js';
  import { counts, events } from './queries.js';

  let { entry = $bindable(), params, guard, onhash, onsearch, onopen } = $props();

  let sets = $derived(tree(entry.model));
  let chosen = $derived((params.get('data') ?? '').split('/')[2]);
  let name = $derived(sets.some((s) => s.name === chosen) ? chosen : sets[0]?.name);
  let set = $derived(name && dataset(entry.model, name));
  let exploring = $derived(params.has('explore'));
  let range = $state.raw({ earliest: '-24h', latest: 'now' });
  let writable = $derived(!!entry.acl.can_write);

  let found = $state.raw({});
  /** Nouveau sous-ensemble : `{ title, condition }`. */
  let draft = $state(null);
  let busy = $state(false);

  const address = (set, more = []) => String(new URLSearchParams([['data', `${entry.acl.app}/${entry.name}/${set}`], ...more]));

  // One count per root; a set without a count keeps its place empty.
  $effect(() => {
    const [model, time, app] = [entry.model, range, entry.acl.app];
    const stop = new AbortController();
    found = {};
    for (const root of sets.filter((s) => !s.depth)) {
      const d = dataset(model, root.name);
      const query = d.kind === 'events' ? counts(entry.name, root.name) : `${events(entry.name, d)} | stats count | eval nodename="${root.name}"`;
      rows(query, time, app, stop.signal).then(({ rows: l }) => {
        const got = Object.fromEntries(l.map((r) => [r.nodename, Number(r.count)]));
        for (const s of sets) if (s.path === root.name || (d.kind === 'events' && s.path.startsWith(`${root.name}.`))) got[s.path] ??= 0;
        found = { ...found, ...got };
      }).catch(() => {}); // The content shows the error of the same search.
    }
    return () => stop.abort();
  });

  /** Saves a change; returns what `change` returned, or `undefined` on failure. */
  async function save(change) {
    busy = true;
    let made;
    const ok = await guard(async () => {
      const { entry: now, result } = await edit(entry, change);
      entry = now;
      made = result ?? true;
    });
    busy = false;
    return ok ? made : undefined;
  }

  async function addDraft(event) {
    event.preventDefault();
    const made = await save((m) => addSubset(m, name, draft.title.trim(), draft.condition.trim()));
    if (!made) return;
    draft = null;
    onhash(address(made));
  }

  async function drop() {
    const parts = sets.filter((s) => s.path.startsWith(`${set.path}.`)).length;
    if (sets.length === parts + 1) {
      if (!await confirmed(tr('Delete the dataset “{name}”? The searches and dashboards that use it will fail.', { name: entry.title }))) return;
      busy = true;
      if (await guard(() => remove(entry))) location.hash = 'data=';
      busy = false;
    } else if (await confirmed(parts ? tr('Remove “{name}” and its subsets?', { name: set.title }) : tr('Remove “{name}”?', { name: set.title }))) {
      const next = set.parent || sets.find((s) => !s.depth && s.name !== name).name;
      if (await save((m) => removeDataset(m, name))) onhash(address(next));
    }
  }
</script>

<div class="toolbar">
  <a href="#data=">{tr('Datasets')}</a><h2>{entry.title}</h2>
  <span class="spacer"></span>
  <div class="data-range"><TimeRange value={range} onchange={(v) => (range = v)} /></div>
</div>
{#if !set}<p class="muted">{tr('This dataset is empty.')}</p>
{:else}
  <div class="split">
    <aside class="card">
      <h2>{tr('Sets')}</h2>
      <ul class="data-tree">
        {#each sets as s (s.name)}
          <li style:padding-left="{s.depth * 14}px">
            <a href="#{address(s.name, exploring ? [['explore', '']] : [])}" aria-current={s.name === name ? 'true' : undefined}><span>{s.title}</span>{#if s.path in found}<span class="muted">{fmt(found[s.path])}</span>{/if}</a>
          </li>
        {/each}
      </ul>
      {#if writable && set.kind === 'events'}
        {#if draft}
          <form class="data-form" onsubmit={addDraft}>
            <p class="muted">{tr('Subset of “{name}”', { name: set.title })}</p>
            <label>{tr('Name')} <input bind:value={draft.title} required /></label>
            <label>{tr('Condition')} <textarea rows="2" spellcheck="false" bind:value={draft.condition} required placeholder="status>=400"></textarea></label>
            <div class="ed-buttons"><button class="primary" disabled={busy}>{tr('Add')}</button><button type="button" onclick={() => (draft = null)}>{tr('Cancel')}</button></div>
          </form>
        {:else}<button onclick={() => (draft = { title: '', condition: '' })}>{tr('Add a subset')}</button>{/if}
      {/if}
    </aside>
    <div class="data-main">
      <div class="toolbar">
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected={!exploring} onclick={() => onhash(address(name))}>{tr('Content')}</button>
          <button role="tab" aria-selected={exploring} onclick={() => onhash(address(name, [['explore', '']]))}>{tr('Explore')}</button>
        </div>
        <span class="spacer"></span>
        <button onclick={() => onsearch({ query: events(entry.name, set), ...range })}>{tr('Open in Search')}</button>
        {#if writable && (set.path !== set.root || sets.some((s) => !s.path.startsWith(set.root)) || entry.acl.removable)}<button disabled={busy} onclick={drop}>{tr('Delete')}</button>{/if}
      </div>
      {#if exploring}
        {#key name}
          <Explorer {entry} {set} {range} {params} {onopen} {onsearch} onparams={(more) => onhash(address(name, more))}
            onsubset={writable && set.kind === 'events' ? (condition) => (draft = { title: '', condition }) : undefined} />
        {/key}
      {:else}
        {#key name}<Content bind:entry {set} {range} {writable} {busy} {guard} {save} link={(more) => `#${address(name, [['explore', ''], ...Object.entries(more)])}`} />{/key}
      {/if}
    </div>
  </div>
{/if}
