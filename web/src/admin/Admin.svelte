<script>
  import { confirmed } from '../dialog.js';
  // Server administration: each part only shows to who can use it.
  import { tr } from '../i18n.js';
  import { Unauthorized } from '../splunk.js';
  import Apps from './Apps.svelte';
  import Config from './Config.svelte';
  import Deployment from './Deployment.svelte';
  import Forwarders from './Forwarders.svelte';
  import Indexes from './Indexes.svelte';
  import Inputs from './Inputs.svelte';
  import Lookups from './Lookups.svelte';
  import Roles from './Roles.svelte';
  import Server from './Server.svelte';
  import Users from './Users.svelte';
  import { product, restart, restartNotice } from './api.js';

  let { can, section = $bindable(), onexpired, onsearch } = $props();

  const sections = $derived([['server', tr('Server')], ['indexes', tr('Indexes')], ...(can.inputs ? [['inputs', tr('Data inputs')]] : []), ...(can.config ? [['forwarders', tr('Forwarders')]] : []), ...(can.deployment ? [['deployment', tr('Deployment')]] : []), ...(can.lookups ? [['lookups', tr('Lookup tables')]] : []), ...(can.apps ? [['apps', tr('Apps')]] : []), ...(can.config ? [['config', tr('Configuration')]] : []), ...(can.users ? [['users', tr('Users')]] : []), ...(can.roles ? [['roles', tr('Roles')]] : [])]);
  const shown = $derived(sections.some(([s]) => s === section) ? section : 'server');
  let error = $state('');

  /** True if the action succeeded. */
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

  let machine = $state.raw(null);
  /** Why restart; empty: nothing is waiting. */
  let waiting = $state('');
  let restarting = $state(false);
  const readNotice = async () => (waiting = (await restartNotice()) || waiting);
  // svelte-ignore state_referenced_locally
  if (can.config || can.lookups || can.deployment) guard(async () => {
    machine = await product();
    if (can.config) await readNotice();
  });

  /** urbex says itself what is waiting, and goes quiet if everything has come back; Splunk does not say it for a .conf file. */
  async function saved(needs) {
    const notice = await restartNotice();
    waiting = notice || (machine.urbex ? '' : needs ? tr('The server must be restarted for changes to take effect.') : waiting);
  }

  async function relaunch() {
    if (!await confirmed(tr('Restart the server? Searches in progress stop, and you will sign in again.'))) return;
    restarting = true;
    await guard(async () => {
      const before = (await product()).started;
      await restart();
      for (let tries = 0; ; tries++) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          // A lost session also proves that the server has come back.
          if ((await product()).started !== before) break;
        } catch (e) {
          if (e instanceof Unauthorized) throw new Unauthorized(tr('The server has restarted. Sign in again.'));
        }
        if (tries > 150) throw new Error(tr('The server does not answer. If its address changed, change it here too.'));
      }
      waiting = '';
    });
    restarting = false;
  }
</script>

<nav class="tabs admin-tabs" aria-label={tr('Administration')}>
  {#each sections as [id, label] (id)}
    <button aria-current={shown === id ? 'page' : undefined} onclick={() => { error = ''; section = id; }}>{label}</button>
  {/each}
</nav>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if restarting}<p class="card conf-restart" role="status"><progress></progress> {tr('The server is restarting…')}</p>
{:else if waiting}<p class="card conf-restart" role="status"><span>{waiting}</span>{#if can.restart}<button class="primary" onclick={relaunch}>{tr('Restart')}</button>{/if}</p>{/if}
{#if shown === 'server'}<Server {guard} />
{:else if shown === 'indexes'}<Indexes {can} {guard} {onsearch} />
{:else if shown === 'inputs'}<Inputs {can} {guard} {onsearch} />
{:else if shown === 'forwarders'}{#if machine}<Forwarders {can} {guard} {onsearch} oninputs={() => (section = 'inputs')} />{/if}
{:else if shown === 'deployment'}{#if machine}<Deployment {can} server={machine} {guard} />{/if}
{:else if shown === 'lookups'}{#if machine}<Lookups server={machine} {guard} {onsearch} />{/if}
{:else if shown === 'apps'}<Apps {guard} />
{:else if shown === 'config'}{#if machine}<Config server={machine} {guard} {onsearch} onsaved={saved} />{/if}
{:else if shown === 'users'}<Users {can} {guard} {onexpired} />
{:else}<Roles {guard} />{/if}
