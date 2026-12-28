<script>
  // Administration du serveur : chaque partie n'apparaît qu'à qui peut s'en servir.
  import { tr } from '../i18n.js';
  import { Unauthorized } from '../splunk.js';
  import Apps from './Apps.svelte';
  import Indexes from './Indexes.svelte';
  import Inputs from './Inputs.svelte';
  import Roles from './Roles.svelte';
  import Server from './Server.svelte';
  import Users from './Users.svelte';

  let { can, section = $bindable(), onexpired, onsearch } = $props();

  const sections = $derived([['server', tr('Server')], ['indexes', tr('Indexes')], ...(can.inputs ? [['inputs', tr('Data inputs')]] : []), ...(can.apps ? [['apps', tr('Apps')]] : []), ...(can.users ? [['users', tr('Users')]] : []), ...(can.roles ? [['roles', tr('Roles')]] : [])]);
  const shown = $derived(sections.some(([s]) => s === section) ? section : 'server');
  let error = $state('');

  /** Vrai si l'action a réussi. */
  async function guard(action) {
    try {
      await action();
      error = '';
      return true;
    } catch (e) {
      if (e instanceof Unauthorized) onexpired(e.message);
      else error = e.message;
      return false;
    }
  }
</script>

<nav class="tabs admin-tabs" aria-label={tr('Administration')}>
  {#each sections as [id, label] (id)}
    <button aria-current={shown === id ? 'page' : undefined} onclick={() => { error = ''; section = id; }}>{label}</button>
  {/each}
</nav>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if shown === 'server'}<Server {guard} />
{:else if shown === 'indexes'}<Indexes {can} {guard} {onsearch} />
{:else if shown === 'inputs'}<Inputs {can} {guard} {onsearch} />
{:else if shown === 'apps'}<Apps {guard} />
{:else if shown === 'users'}<Users {can} {guard} {onexpired} />
{:else}<Roles {guard} />{/if}
