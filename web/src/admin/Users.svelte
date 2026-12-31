<script>
  import { confirmed } from '../dialog.js';
  import { tr } from '../i18n.js';
  import { zoneNames } from '../zone.js';
  import { removeUser, roles, saveUser, users } from './api.js';
  import { changed } from './values.js';

  let { can, guard, onexpired } = $props();

  let all = $state.raw(null);
  let known = $state.raw([]);
  /** Account being set; `{}`: a new one. */
  let edited = $state.raw(null);
  let draft = $state({});
  let password = $state('');
  let oldpassword = $state('');
  let busy = $state(false);
  /** Account held by a directory: only its time zone is set here. */
  const held = (u) => Boolean(u.type) && u.type !== 'Splunk';

  const load = async () => ([all, known] = await Promise.all([users(), roles().then((l) => l.map((r) => r.name))]));
  guard(load);

  function edit(user) {
    edited = user;
    password = oldpassword = '';
    draft = { name: user.name ?? '', realname: user.realname ?? '', email: user.email ?? '', tz: user.tz ?? '', roles: user.name ? [...(user.roles ?? [])] : ['user'] };
  }

  async function submit(event) {
    event.preventDefault();
    busy = true;
    const me = edited.name === can.username;
    const done = await guard(async () => {
      if (!draft.roles.length) throw new Error(tr('Choose at least one role.'));
      const values = { ...changed(draft, edited), ...(password && { password }), ...(password && me && { oldpassword }) };
      if (Object.keys(values).length) await saveUser(edited.name, values);
      if (me && password) return onexpired(tr('Password changed. Sign in again.'));
      await load();
    });
    if (done) edited = null;
    busy = false;
  }

  const drop = async (name) => await confirmed(tr('Delete the user “{name}”?', { name })) && guard(async () => {
    await removeUser(name);
    await load();
  });
</script>

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar"><h2>{tr('Users')}</h2><span class="spacer"></span><button onclick={() => edit({})}>{tr('New user')}</button></div>
  {#if edited}
    <form class="card db-form" onsubmit={submit} aria-label={edited.name ?? tr('New user')}>
      <h3>{edited.name ?? tr('New user')}</h3>
      {#if !edited.name}<label>{tr('Name')} <input bind:value={draft.name} required pattern="[^\s:\/\\\-.#][^\s:\/\\]*" title={tr('No space, colon or slash')} autocomplete="off" /></label>{/if}
      {#if edited.name === can.username && password}<label>{tr('Current password')} <input type="password" bind:value={oldpassword} required autocomplete="current-password" /></label>{/if}
      {#if held(edited)}<p class="muted full">{tr('This account comes from {type}: its name, password and roles are managed there.', { type: edited.type })}</p>
      {:else}
      <label>{edited.name ? tr('New password') : tr('Password')} <input type="password" bind:value={password} required={!edited.name} minlength="8" placeholder={edited.name ? tr('Unchanged') : tr('8 characters or more')} autocomplete="new-password" /></label>
      <label>{tr('Full name')} <input bind:value={draft.realname} autocomplete="off" /></label>
      <label>{tr('Email')} <input type="email" bind:value={draft.email} autocomplete="off" /></label>
      {/if}
      <label>{tr('Time zone')}
        <select bind:value={draft.tz}>
          <option value="">{tr('Server time zone')}</option>
          {#each zoneNames(draft.tz) as z}<option value={z}>{z.replaceAll('_', ' ')}</option>{/each}
        </select>
      </label>
      {#if !held(edited)}
        <fieldset class="full"><legend>{tr('Roles')}</legend>
          {#each [...new Set([...known, ...draft.roles])] as r (r)}<label class="check"><input type="checkbox" value={r} bind:group={draft.roles} /> {r}</label>{/each}
        </fieldset>
      {/if}
      <div class="ed-buttons">
        <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
        <button type="button" onclick={() => (edited = null)}>{tr('Cancel')}</button>
      </div>
    </form>
  {/if}
  <section class="card scroll admin-list">
    <table>
      <thead><tr><th>{tr('Name')}</th><th>{tr('Type')}</th><th>{tr('Full name')}</th><th>{tr('Email')}</th><th>{tr('Roles')}</th><th>{tr('Time zone')}</th><th></th></tr></thead>
      <tbody>
        {#each all as u (u.name)}
          <tr>
            <th scope="row">{u.name}</th><td>{held(u) ? u.type : tr('Local')}</td><td>{u.realname}</td><td>{u.email}</td><td>{(u.roles ?? []).join(', ')}</td><td>{u.tz || '–'}</td>
            <td class="admin-actions">
              <button onclick={() => edit(u)}>{tr('Edit')}</button>
              {#if u.name !== can.username}<button onclick={() => drop(u.name)}>{tr('Delete')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}
