<script>
  import { confirmed } from '../dialog.js';
  // Stanzas of one kind: list, creation, setting, disabling and removal.
  import { tr } from '../i18n.js';
  import ConfForm from './ConfForm.svelte';
  import { createStanza, editStanza, encoded, removeStanza } from './api.js';
  import { isSecret, listed, plain, shortName, tagsOf } from './conf.js';
  import { reveal } from './values.js';

  let { def, server, entries, lists, apps, guard, onchange, onsearch } = $props();

  let filter = $state('');
  /** Stanza being set; `{}`: a new one. */
  let edited = $state.raw(null);

  const all = $derived(entries.filter((e) => listed(def, e.name, e.content)));
  const visible = $derived(all.filter((e) => `${e.name} ${e.acl.app}`.toLowerCase().includes(filter.trim().toLowerCase())));
  /** Splunk cannot remove a stanza with an encoded name: its tags are removed. */
  const removable = (e) => e.acl.removable && (server.urbex || !encoded(e.name));
  const label = (e) => shortName(def, def.tags ? decode(e.name) : e.name);
  const heading = (key) => def.fields?.find((f) => f.key === key)?.label ?? key;

  function decode(name) {
    try { return decodeURIComponent(name); } catch { return name; }
  }
  /** `[field=value]`: the value of a tag is written encoded, as in an address; `/` stays in clear, otherwise Splunk no longer finds the stanza. */
  function stanzaName(name) {
    if (!def.tags) return (def.prefix ?? '') + name;
    const i = name.indexOf('=');
    return `${name.slice(0, i).trim()}=${encodeURIComponent(name.slice(i + 1).trim()).replaceAll('%2F', '/')}`;
  }

  async function save(name, values, app) {
    const done = await guard(async () => {
      if (!edited.name) await createStanza(def.file, app, stanzaName(name), values);
      else if (Object.keys(values).length) await editStanza(def.file, edited, values);
      await onchange();
    });
    if (done) edited = null;
  }
  const act = (action) => guard(async () => {
    await action();
    await onchange();
  });
  const drop = async (e) => await confirmed(tr('Delete “{name}”?', { name: label(e) })) && act(() => removeStanza(def.file, e));
  async function toggle(e, box) {
    if (!(await act(() => editStanza(def.file, e, { disabled: e.content.disabled ? 0 : 1 })))) box.checked = !e.content.disabled;
  }
</script>

<div class="toolbar">
  <input type="search" bind:value={filter} placeholder={tr('Filter')} aria-label={tr('Filter')} />
  <span class="muted">{visible.length === all.length ? all.length : `${visible.length} / ${all.length}`}</span><span class="spacer"></span>
  <button onclick={() => (edited = {})}>{def.add}</button>
</div>
{#if edited}
  {#key edited}
    <div {@attach reveal}><ConfForm {def} {server} {lists} {apps} old={edited.name ? edited : null} title={edited.name ? label(edited) : def.add} onsave={save} oncancel={() => (edited = null)} /></div>
  {/key}
{/if}
<section class="card scroll admin-list">
  {#if !visible.length}<p class="muted">{tr('Nothing here yet.')}</p>
  {:else}
    <table>
      <thead><tr><th>{def.naming}</th>{#if def.tags}<th>{tr('Tags')}</th>{/if}{#each def.columns ?? [] as c (c)}<th>{heading(c)}</th>{/each}<th>{tr('App')}</th>{#if def.toggles}<th>{tr('Active')}</th>{/if}<th></th></tr></thead>
      <tbody>
        {#each visible as e (`${e.acl.app} ${e.name}`)}
          <tr class:off={def.toggles && e.content.disabled}>
            <th scope="row" class="admin-path">{label(e)}</th>
            {#if def.tags}<td>{tagsOf(e.content).join(', ') || '–'}</td>{/if}
            {#each def.columns ?? [] as c (c)}<td class="conf-cell">{isSecret(c) ? '' : plain(e.content[c]) || '–'}</td>{/each}
            <td>{e.acl.app}</td>
            {#if def.toggles}<td><input type="checkbox" checked={!e.content.disabled} aria-label={`${tr('Active')} : ${label(e)}`} onchange={(ev) => toggle(e, ev.currentTarget)} /></td>{/if}
            <td class="admin-actions">
              {#if def.search}<button onclick={() => onsearch({ query: def.search(e.name), earliest: '-24h', latest: 'now' })}>{tr('Search')}</button>{/if}
              <button onclick={() => (edited = e)}>{tr('Edit')}</button>
              {#if removable(e)}<button onclick={() => drop(e)}>{tr('Delete')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>
