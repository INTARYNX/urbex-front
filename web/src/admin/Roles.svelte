<script>
  import { confirmed } from '../dialog.js';
  import { tr } from '../i18n.js';
  import { capabilities, indexes, removeRole, roles, saveRole } from './api.js';
  import { changed, patterns } from './values.js';

  let { guard } = $props();

  let all = $state.raw(null);
  let names = $state.raw([]);
  let abilities = $state.raw([]);
  /** Role being set; `{}`: a new one. */
  let edited = $state.raw(null);
  let draft = $state({});
  let filter = $state('');
  let busy = $state(false);

  const FIELDS = ['imported_roles', 'srchIndexesAllowed', 'srchIndexesDefault', 'capabilities'];
  const BUILT_IN = ['admin', 'power', 'user'];

  const load = async () => (all = await roles());
  guard(async () => {
    const [, i, c] = await Promise.all([load(), indexes(), capabilities()]);
    names = i.map((x) => x.name);
    abilities = c;
  });

  const choices = $derived(edited ? patterns(names, [...(edited.srchIndexesAllowed ?? []), ...(edited.srchIndexesDefault ?? [])]) : []);
  const parents = $derived((all ?? []).filter((r) => draft.imported_roles?.includes(r.name)));
  /** What the ticked roles already give, and their own. */
  const from = (field) => [...new Set(parents.flatMap((r) => [...(r[field] ?? []), ...(r[`imported_${field}`] ?? [])]))];
  const inherited = $derived(from('capabilities'));
  const given = $derived(from('srchIndexesAllowed'));
  const label = (index) => (index === '*' ? tr('All (except internal)') : index === '_*' ? tr('All internal') : index);

  function edit(role) {
    edited = role;
    filter = '';
    draft = { name: role.name ?? '', srchFilter: role.srchFilter ?? '', ...Object.fromEntries(FIELDS.map((f) => [f, [...(role[f] ?? [])]])) };
    if (!role.name) draft.imported_roles = ['user'];
  }

  // Without `bind:group`: put in a shared snippet, it mixes the lists together.
  const tick = (field, value, on) => (draft[field] = on ? [...draft[field], value] : draft[field].filter((v) => v !== value));

  async function submit(event) {
    event.preventDefault();
    busy = true;
    const done = await guard(async () => {
      const values = changed(draft, edited);
      if (Object.keys(values).length) await saveRole(edited.name, values);
      await load();
    });
    if (done) edited = null;
    busy = false;
  }

  const drop = async (name) => await confirmed(tr('Delete the role “{name}”?', { name })) && guard(async () => {
    await removeRole(name);
    await load();
  });
</script>

{#snippet boxes(legend, field, values, text = (v) => v)}
  <fieldset class="full"><legend>{legend}</legend>
    {#each values as v (v)}<label class="check"><input type="checkbox" checked={draft[field].includes(v)} onchange={(e) => tick(field, v, e.currentTarget.checked)} /> {text(v)}</label>{/each}
  </fieldset>
{/snippet}

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar"><h2>{tr('Roles')}</h2><span class="spacer"></span><button onclick={() => edit({})}>{tr('New role')}</button></div>
  {#if edited}
    <form class="card db-form" onsubmit={submit} aria-label={edited.name ?? tr('New role')}>
      <h3>{edited.name ?? tr('New role')}</h3>
      {#if !edited.name}<label>{tr('Name')} <input bind:value={draft.name} required pattern="[a-z0-9_\-][a-z0-9_.\-]*" title={tr('Lower case letters, digits, _ and -')} autocomplete="off" /></label>{/if}
      {@render boxes(tr('Inherits everything from'), 'imported_roles', all.map((r) => r.name).filter((r) => r !== edited.name))}
      {@render boxes(tr('Can read these indexes'), 'srchIndexesAllowed', choices, label)}
      {#if given.length}<p class="muted full">{tr('Already inherited: {list}', { list: given.map(label).join(', ') })}</p>{/if}
      {@render boxes(tr('Searched when a search names no index'), 'srchIndexesDefault', choices, label)}
      <label class="full">{tr('Only see events that match')} <input bind:value={draft.srchFilter} placeholder="host=web-*" autocomplete="off" spellcheck="false" /></label>
      <fieldset class="full"><legend>{tr('Capabilities')}</legend>
        {#if abilities.length > 20}<input class="admin-find" type="search" bind:value={filter} placeholder={tr('Filter')} aria-label={tr('Filter the capabilities')} />{/if}
        <div class="admin-abilities">
          {#each abilities.filter((c) => c.includes(filter.trim().toLowerCase())) as c (c)}
            <label class="check"><input type="checkbox" checked={draft.capabilities.includes(c)} onchange={(e) => tick('capabilities', c, e.currentTarget.checked)} /> <span>{c}{#if inherited.includes(c)}{' '}<span class="muted">{tr('inherited')}</span>{/if}</span></label>
          {/each}
        </div>
      </fieldset>
      <div class="ed-buttons">
        <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
        <button type="button" onclick={() => (edited = null)}>{tr('Cancel')}</button>
      </div>
    </form>
  {/if}
  <section class="card scroll admin-list">
    <table>
      <thead><tr><th>{tr('Name')}</th><th>{tr('Inherits from')}</th><th>{tr('Indexes read')}</th><th>{tr('Event filter')}</th><th></th></tr></thead>
      <tbody>
        {#each all as r (r.name)}
          {@const read = [...new Set([...(r.srchIndexesAllowed ?? []), ...(r.imported_srchIndexesAllowed ?? [])])]}
          <tr>
            <th scope="row">{r.name}</th><td>{(r.imported_roles ?? []).join(', ') || '–'}</td><td>{read.map(label).join(', ') || '–'}</td>
            <td>{#if r.srchFilter}<code>{r.srchFilter}</code>{:else}–{/if}</td>
            <td class="admin-actions">
              <button onclick={() => edit(r)}>{tr('Edit')}</button>
              {#if !BUILT_IN.includes(r.name)}<button onclick={() => drop(r.name)}>{tr('Delete')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}
