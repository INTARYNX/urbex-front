<script>
  import { tr } from './i18n.js';
  import * as splunk from './splunk.js';
  import { chosenZone, zoneNames } from './zone.js';

  let { languages, modules = [], onexpired } = $props();

  const current = chosenZone();
  const zones = zoneNames(current);

  let open = $state(false);
  let zone = $state(current);
  let error = $state('');
  let box;
  /** Application ouverte à la connexion ; lue à l'ouverture du menu. */
  let home = $state('');

  $effect(() => {
    if (open && modules.length) splunk.defaultApp().then((app) => (home = modules.some((m) => m.app === app) ? app : 'search'), () => {});
  });

  async function changeHome() {
    error = '';
    try {
      await splunk.saveDefaultApp(home);
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  async function change() {
    error = '';
    try {
      await splunk.saveZone(zone);
      location.reload();
    } catch (e) {
      zone = current;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }
</script>

<svelte:window onclick={(e) => { if (open && !box.contains(e.target)) open = false; }} onkeydown={(e) => { if (e.key === 'Escape') open = false; }} />

<div class="settings" bind:this={box}>
  <button aria-expanded={open} onclick={() => (open = !open)}>{tr('Settings')}</button>
  {#if open}
    <div class="card">
      <label>{tr('Language')} {@render languages()}</label>
      <label>{tr('Time zone')}
        <select bind:value={zone} onchange={change}>
          <option value="">{tr('Server time zone')}</option>
          {#each zones as z}<option value={z}>{z.replaceAll('_', ' ')}</option>{/each}
        </select>
      </label>
      {#if modules.length}
        <label>{tr('Open at sign-in')}
          <select bind:value={home} onchange={changeHome}>
            <option value="search">{tr('Search')}</option>
            {#each modules as m (m.app)}<option value={m.app}>{m.label}</option>{/each}
          </select>
        </label>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </div>
  {/if}
</div>
