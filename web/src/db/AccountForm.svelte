<script>
  import { tr } from '../i18n.js';
  import { save } from './api.js';

  let { identity, guard, onsaved, onclose } = $props();

  // svelte-ignore state_referenced_locally
  const old = identity;
  let username = $state(old.username ?? '');
  let password = $state('');

  const submit = (event) => {
    event.preventDefault();
    guard(async () => {
      await save('identities', old.name, { username: username.trim(), ...(password && { password }) });
      await onsaved();
    });
  };
</script>

<form class="card db-form" onsubmit={submit} aria-label={old.name}>
  <h3>{old.name}</h3>
  <label>{tr('User')} <input bind:value={username} required autocomplete="off" /></label>
  <label>{tr('Password')} <input type="password" bind:value={password} placeholder={tr('Unchanged')} autocomplete="new-password" /></label>
  <div class="ed-buttons">
    <button class="primary">{tr('Save')}</button>
    <button type="button" onclick={onclose}>{tr('Cancel')}</button>
  </div>
</form>
