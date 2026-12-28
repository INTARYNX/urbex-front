<script>
  // Partage d'une vue : pour qui elle est visible, et quels rôles la lisent ou la modifient.
  import { tr } from './i18n.js';
  import { permissions, rights } from './share.js';
  import * as splunk from './splunk.js';

  let { view, onshared, onclose, onexpired } = $props();

  let sharing = $derived(view.acl.sharing);
  let roles = $state.raw(null);
  let read = $state([]);
  let write = $state([]);
  let busy = $state(false);
  let error = $state('');

  async function guard(action) {
    error = '';
    busy = true;
    try { await action(); } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
    busy = false;
  }

  guard(async () => ({ roles, read, write } = rights(view.acl, await splunk.listRoles())));

  const submit = (event) => {
    event.preventDefault();
    guard(async () => onshared(await splunk.shareView(view, sharing, permissions(read, write))));
  };
</script>

<form class="card share" onsubmit={submit}>
  <label>{tr('Visible to')}
    <select bind:value={sharing}>
      <option value="user" disabled={!view.acl.can_share_user}>{tr('Only {name}', { name: view.acl.owner })}</option>
      <option value="app" disabled={!view.acl.can_share_app}>{tr('Users of the app “{name}”', { name: view.acl.app })}</option>
      <option value="global" disabled={!view.acl.can_share_global}>{tr('Users of all apps')}</option>
    </select>
  </label>
  {#if !view.acl.can_share_app && view.acl.sharing === 'user'}<p class="muted">{tr('Your role cannot share in the app “{name}”.', { name: view.acl.app })}</p>{/if}
  {#if sharing !== 'user' && roles}
    <table>
      <thead><tr><th>{tr('Role')}</th><th>{tr('Can open')}</th><th>{tr('Can edit')}</th></tr></thead>
      <tbody>
        {#each [['*', tr('All roles')], ...roles.map((r) => [r, r])] as [role, label] (role)}
          <tr>
            <th scope="row">{label}</th>
            <td><input type="checkbox" value={role} bind:group={read} disabled={role !== '*' && read.includes('*')} aria-label={tr('{name}: can open', { name: label })} /></td>
            <td><input type="checkbox" value={role} bind:group={write} disabled={role !== '*' && write.includes('*')} aria-label={tr('{name}: can edit', { name: label })} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="muted">{tr('A role that can edit can also open. Each search still runs with the rights of the person who opens the page.')}</p>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="ed-buttons">
    <button class="primary" disabled={busy || !roles}>{busy && roles ? tr('Saving…') : tr('Save')}</button>
    <button type="button" onclick={onclose}>{tr('Close')}</button>
  </div>
</form>
