<script>
  // Groups of the directory, and the roles each one gives.
  import { tr } from '../i18n.js';
  import { directoryGroups, roles, saveGroup } from './api.js';
  import { reveal } from './values.js';

  let { server, guard } = $props();

  let all = $state.raw(null);
  let known = $state.raw([]);
  let filter = $state('');
  let edited = $state.raw(null);
  let chosen = $state([]);
  let busy = $state(false);

  const load = async () => ([all, known] = await Promise.all([directoryGroups(), roles().then((l) => l.map((r) => r.name))]));
  // An unreachable directory is reported at the top of the page.
  guard(load).then((done) => { if (!done) all = []; });

  const visible = $derived((all ?? []).filter((g) => `${g.name} ${g.strategy} ${g.roles.join(' ')}`.toLowerCase().includes(filter.trim().toLowerCase())));

  function edit(group) {
    edited = group;
    chosen = [...group.roles];
  }

  async function submit(event) {
    event.preventDefault();
    busy = true;
    const done = await guard(async () => {
      await saveGroup(edited, chosen, server);
      await load();
    });
    if (done) edited = null;
    busy = false;
  }
</script>

<h3>{tr('Groups and roles')}</h3>
<p class="muted">{tr('Someone may sign in when one of their groups gives at least one role.')}</p>
{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar">
    <input type="search" bind:value={filter} placeholder={tr('Filter')} aria-label={tr('Filter')} />
    <span class="muted">{visible.length === all.length ? all.length : `${visible.length} / ${all.length}`}</span>
  </div>
  {#if edited}
    {#key edited}
      <form class="card db-form" onsubmit={submit} aria-label={edited.name} {@attach reveal}>
        <h3>{edited.name}</h3>
        <fieldset class="full"><legend>{tr('Roles')}</legend>
          {#each [...new Set([...known, ...chosen])] as r (r)}<label class="check"><input type="checkbox" value={r} bind:group={chosen} /> {r}</label>{/each}
        </fieldset>
        <div class="ed-buttons">
          <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
          <button type="button" onclick={() => (edited = null)}>{tr('Cancel')}</button>
        </div>
      </form>
    {/key}
  {/if}
  <section class="card scroll admin-list">
    {#if !visible.length}<p class="muted">{tr('No group found.')}</p>
    {:else}
      <table>
        <thead><tr><th>{tr('Group')}</th><th>{tr('Directory')}</th><th>{tr('Members')}</th><th>{tr('Roles')}</th><th></th></tr></thead>
        <tbody>
          {#each visible as g (`${g.strategy},${g.name}`)}
            <tr>
              <th scope="row">{g.name}</th><td>{g.strategy}</td><td>{g.users.length}</td><td>{g.roles.join(', ') || '–'}</td>
              <td class="admin-actions"><button onclick={() => edit(g)}>{tr('Edit')}</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}
