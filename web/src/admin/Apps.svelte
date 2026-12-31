<script>
  import { typed } from '../dialog.js';
  // Applications: their archive is examined before being installed. Splunk only receives them through its own screen.
  import { tr, trn } from '../i18n.js';
  import { allowedApps } from '../simplexml/scripts/access.js';
  import { apps, installApp, previewApp, removeApp, server, switchApp } from './api.js';
  import { appContents, fmtSize, reveal } from './values.js';

  let { guard } = $props();

  let all = $state.raw(null);
  let uploads = $state(false);
  /** Archive choisie : `{ file, app }`. */
  let chosen = $state.raw(null);
  let busy = $state(false);
  let over = $state(false);
  let done = $state('');
  let restart = $state(false);

  const load = async () => (all = await apps());
  guard(async () => {
    const [, { info }] = await Promise.all([load(), server()]);
    uploads = info.product_type === 'urbex';
  });

  const LABELS = {
    views: () => tr('Dashboards and Suites'),
    extensions: () => tr('Extensions'),
    scheduled_searches: () => tr('Scheduled searches'),
    lookups: () => tr('Lookup tables'),
    inputs: () => tr('Data inputs'),
    indexes: () => tr('Indexes'),
    roles: () => tr('Roles'),
    programs: () => tr('Programs'),
    configuration: () => tr('Configuration files'),
  };

  async function examine(file) {
    if (!file) return;
    chosen = null;
    done = '';
    busy = true;
    await guard(async () => {
      const [app, allowed] = await Promise.all([previewApp(file), allowedApps()]);
      chosen = { file, app, allowed: allowed.includes(app.name) };
    });
    busy = false;
  }

  /** Makes a change, rereads the list and says so. */
  async function change(app, action, text) {
    busy = true;
    done = '';
    const ok = await guard(async () => {
      await action();
      await load();
    });
    if (ok) {
      done = text;
      // The module tabs follow.
      window.dispatchEvent(new Event('appschange'));
      restart ||= !!app.state_change_requires_restart;
    }
    busy = false;
    return ok;
  }

  async function install() {
    const { file, app } = chosen;
    if (await change(app, () => installApp(file, app.installed), tr('“{name}” is installed.', { name: app.label }))) chosen = null;
  }
  const toggle = (app) => change(app, () => switchApp(app), app.disabled ? tr('“{name}” is turned on.', { name: app.label }) : tr('“{name}” is turned off.', { name: app.label }));

  async function drop(app) {
    const answer = await typed(tr('This deletes the app “{label}”, with the dashboards and settings saved in it. Type {name} to confirm.', { label: app.label, name: app.name }));
    if (answer === null) return;
    const remove = async () => {
      if (answer.trim() !== app.name) throw new Error(tr('The name does not match: nothing was deleted.'));
      await removeApp(app);
    };
    await change(app, remove, tr('“{name}” is removed.', { name: app.label }));
  }
</script>

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar">
    <h2>{tr('Apps')}</h2><span class="spacer"></span>
    {#if uploads}
      <label class="button">{tr('Install an app')}<input type="file" accept=".tgz,.spl,.gz,.tar,.zip" disabled={busy} onchange={(e) => { examine(e.target.files[0]); e.target.value = ''; }} /></label>
    {/if}
  </div>
  {#if done}<p role="status">{done}</p>{/if}
  {#if restart}<p role="status">{tr('Restart the server to finish: some settings are only read when it starts.')}</p>{/if}
  {#if !uploads}<p class="muted">{tr('To install an app on Splunk, use Splunk Web: Apps, then Manage Apps.')}</p>
  {:else if chosen}
    {@const { app, allowed } = chosen}
    <section class="card admin-app" {@attach reveal} aria-label={app.label}>
      <h3>{app.label} {app.version ?? ''}</h3>
      <p class="muted">{[app.name, app.author, trn(app.files, '{n} file', '{n} files'), app.size > 1e5 && fmtSize(app.size / 1048576)].filter(Boolean).join(' · ')}</p>
      {#if app.description}<p>{app.description}</p>{/if}
      {#if app.installed}<p><strong>{app.installed_version ? tr('Replaces version {version}.', { version: app.installed_version }) : tr('Replaces the installed app.')}</strong> {tr('Settings and dashboards changed on this server are kept.')}</p>{/if}
      <dl class="admin-facts">
        {#each appContents(app) as [key, list] (key)}<div><dt>{LABELS[key]()}</dt><dd>{list.join(', ')}</dd></div>{/each}
      </dl>
      <ul class="admin-warnings">
        {#if app.programs.length}<li>{tr('It brings programs that the server can run, with the rights of its own account.')}</li>{/if}
        {#if app.inputs.length}<li>{tr('Its data inputs start as soon as it is installed.')}</li>{/if}
        {#if app.roles.length}<li>{tr('It changes the rights of roles.')}</li>{/if}
        {#if app.dashboard_scripts.length}<li>{allowed ? tr('Its dashboards run JavaScript, already allowed on this server.') : tr('Its dashboards contain JavaScript: it stays blocked until an administrator allows it.')}</li>{/if}
        {#if app.ignored_configuration.length}<li>{tr('urbex does not use these files: {list}.', { list: app.ignored_configuration.map((f) => `${f}.conf`).join(', ') })}</li>{/if}
        {#if app.state_change_requires_restart}<li>{tr('The server will have to be restarted.')}</li>{/if}
      </ul>
      <p class="muted">{tr('Only install apps from people you trust.')}</p>
      <div class="ed-buttons">
        <button class="primary" disabled={busy} onclick={install}>{app.installed ? tr('Update') : tr('Install')}</button>
        <button disabled={busy} onclick={() => (chosen = null)}>{tr('Cancel')}</button>
      </div>
    </section>
  {:else}
    <div class="admin-drop" class:over role="group" aria-label={tr('Install an app')}
      ondragover={(e) => { e.preventDefault(); over = true; }} ondragleave={() => (over = false)}
      ondrop={(e) => { e.preventDefault(); over = false; if (!busy) examine(e.dataTransfer.files[0]); }}>
      {busy ? tr('Loading') : tr('Drop an app archive here (.tgz, .spl or .zip). You will see what it contains before installing it.')}
    </div>
  {/if}
  <section class="card scroll admin-list">
    <table>
      <thead><tr><th>{tr('Name')}</th><th>{tr('Version')}</th><th>{tr('State')}</th><th>{tr('Description')}</th><th></th></tr></thead>
      <tbody>
        {#each all as a (a.name)}
          <tr class:off={a.disabled}>
            <th scope="row">{a.label || a.name}{#if a.label && a.label !== a.name}<br /><small class="muted">{a.name}</small>{/if}</th>
            <td>{a.version ?? '–'}</td>
            <td>{a.disabled ? tr('Turned off') : tr('Active')}</td>
            <td class="admin-path">{a.description}</td>
            <td class="admin-actions">
              {#if a.links.disable || a.links.enable}<button disabled={busy} onclick={() => toggle(a)}>{a.disabled ? tr('Turn on') : tr('Turn off')}</button>{/if}
              {#if a.links.remove}<button disabled={busy} onclick={() => drop(a)}>{tr('Delete')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
  <p class="muted">{trn(all.length, '{n} app', '{n} apps')}</p>
{/if}
