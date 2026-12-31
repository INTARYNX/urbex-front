<script>
  import { confirmed } from '../dialog.js';
  // Deployment: which applications the forwarders fetch, and where they stand.
  import { tr } from '../i18n.js';
  import { fmtTime } from '../format.js';
  import { deployment, forgetClient, mapApp, reloadDeployment, removeClass, saveClass, sendDeploymentApp, unmapApp } from './api.js';
  import { appChanges, classValues, clientConf, draftOf, machines, patternsOf, restarts } from './deployment.js';
  import { reveal } from './values.js';

  /** `server`: the product, only urbex receives an archive. */
  let { can, server, guard } = $props();

  // svelte-ignore state_referenced_locally
  const edit = can.deployment.edit;
  let all = $state.raw(null);
  let busy = $state(false);
  let done = $state('');
  let adding = $state(false);
  let copied = $state(false);
  let host = $state(`${location.hostname}:8089`);
  /** Class being set; `{}`: a new one. */
  let edited = $state.raw(null);
  let draft = $state({});

  const load = async () => (all = await deployment());
  $effect(() => {
    guard(load);
    const timer = setInterval(() => !document.hidden && !busy && guard(load), 30000);
    return () => clearInterval(timer);
  });

  const list = $derived(all ? machines(all.clients, Date.now() / 1000) : []);
  const members = (c) => list.filter((m) => m.classes.includes(c.name)).length;
  const STATES = { ok: () => tr('Installed'), failed: () => tr('Failed'), unknown: () => tr('Not confirmed') };
  const conf = $derived(clientConf(host));

  async function change(action, text) {
    busy = true;
    done = '';
    const ok = await guard(async () => {
      try {
        await action();
      } finally {
        await load();
      }
    });
    if (ok) done = text;
    busy = false;
    return ok;
  }

  function open(c) {
    done = '';
    edited = c ?? {};
    draft = draftOf(c, all.apps);
  }

  async function save(event) {
    event.preventDefault();
    const old = edited.name ? edited : null;
    const name = old?.name ?? draft.name.trim();
    const { set, remove } = appChanges(draft, old, all.apps);
    const gone = remove.length && members(old);
    if (gone && !await confirmed(tr('{apps} will be removed from the machines of this class. Continue?', { apps: remove.join(', ') }))) return;
    const ok = await change(async () => {
      const values = classValues(draft, old, all.apps);
      if (!old || Object.keys(values).length) await saveClass(old?.name, old ? values : { name, ...values });
      // Once created, it is then set like the others if an application is refused.
      if (!old) edited = { name };
      for (const app of set) await mapApp(app, name);
      for (const app of remove) await unmapApp(app, name);
    }, tr('“{name}” is saved. The machines follow at their next call.', { name }));
    if (ok) edited = null;
    else if (!old && edited.name) edited = all.classes.find((c) => c.name === name) ?? {};
  }

  const drop = async (c) => await confirmed(tr('Delete “{name}”? Its machines remove the apps it gave them.', { name: c.name })) && change(() => removeClass(c.name), tr('“{name}” is removed.', { name: c.name }));

  async function upload(file) {
    if (!file) return;
    const known = (e) => /already exists/.test(e.message);
    const send = async () => {
      try {
        await sendDeploymentApp(file, false);
      } catch (e) {
        if (!known(e) || !await confirmed(tr('This app is already here. Replace it? The files of its local folder are kept.'))) throw e;
        await sendDeploymentApp(file, true);
      }
    };
    await change(send, tr('The app is ready to deploy.'));
  }

  async function copy() {
    await navigator.clipboard.writeText(conf);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  {#if done}<p role="status">{done}</p>{/if}
  <div class="toolbar"><h2>{tr('Managed machines')}</h2><span class="spacer"></span><button onclick={() => (adding = !adding)} aria-expanded={adding}>{tr('Add a machine')}</button></div>
  {#if adding}
    <section class="card">
      <div class="db-form"><label class="full">{tr('Address and management port of this server, seen from the machine')} <input bind:value={host} autocomplete="off" spellcheck="false" /></label></div>
      <p class="muted">{tr('Put this file in etc/system/local on the machine, then restart the forwarder. It appears here at its first call.')}</p>
      <div class="fwd-file">
        <div class="toolbar"><strong>deploymentclient.conf</strong><span class="spacer"></span>{#if navigator.clipboard}<button onclick={copy}>{copied ? tr('Copied') : tr('Copy')}</button>{/if}</div>
        <pre>{conf}</pre>
      </div>
      <p class="muted">{tr('urbex-forwarder checks the certificate of this server: also copy its authority to the machine and name it in sslRootCAPath.')}</p>
    </section>
  {/if}
  <section class="card scroll admin-list">
    {#if !list.length}<p class="muted">{all.classes.length ? tr('No machine has called yet.') : tr('Create a server class first: until then, this server answers no machine.')}</p>
    {:else}
      <table>
        <thead><tr><th>{tr('Name')}</th><th>{tr('State')}</th><th>{tr('Address')}</th><th>{tr('System')}</th><th>{tr('Classes')}</th><th>{tr('Apps')}</th><th>{tr('Last call')}</th><th></th></tr></thead>
        <tbody>
          {#each list as m (m.id ?? m.guid)}
            <tr>
              <th scope="row" class="admin-path">{m.hostname}{#if m.clientName && m.clientName !== m.guid && m.clientName !== m.hostname}<br /><small class="muted">{m.clientName}</small>{/if}</th>
              <td>{#if m.silent}<strong class="fwd-silent">{tr('Silent')}</strong>{:else}{tr('Active')}{/if}</td>
              <td>{m.ip}</td><td>{m.utsname} <span class="muted">{m.splunkVersion}</span></td>
              <td>{m.classes.join(', ') || '–'}</td>
              <td class="admin-path">{#each m.apps as a (a.name)}<div>{a.name}{' '}<span class={a.state === 'failed' ? 'fwd-silent' : 'muted'}>{STATES[a.state]()}{a.reason && a.state === 'failed' ? ` : ${a.reason}` : ''}</span></div>{:else}–{/each}</td>
              <td>{fmtTime(m.last * 1000)}</td>
              <td class="admin-actions">{#if edit && m.silent}<button disabled={busy} onclick={() => change(() => forgetClient(m.name), '')}>{tr('Forget')}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>

  <div class="toolbar"><h2>{tr('Server classes')}</h2><span class="spacer"></span>{#if edit}<button onclick={() => open(null)}>{tr('New server class')}</button>{/if}</div>
  {#if edited}
    <section class="card" {@attach reveal} aria-label={edited.name ?? tr('New server class')}>
      <form class="db-form" style="align-items: start" onsubmit={save}>
        <h3>{edited.name ?? tr('New server class')}</h3>
        {#if !edited.name}<label class="full">{tr('Name')} <input bind:value={draft.name} required pattern="[A-Za-z0-9 _.~@\-]+" title={tr('Letters, digits, spaces and _ - . ~ @ only.')} autocomplete="off" /></label>{/if}
        <label>{tr('Machines to include, one per line')} <textarea rows="3" bind:value={draft.include} placeholder={'web-*\n10.1.2.*'} spellcheck="false"></textarea></label>
        <label>{tr('Machines to leave out')} <textarea rows="3" bind:value={draft.exclude} spellcheck="false"></textarea></label>
        <label>{tr('Only these systems')} <input bind:value={draft.machines} placeholder="linux-*, windows-*" autocomplete="off" spellcheck="false" /></label>
        <p class="muted full">{tr('A machine is recognized by its client name, its address, its DNS name, its host name or its GUID. * stands for any text.')}</p>
        <fieldset class="full"><legend>{tr('Apps to install')}</legend>
          {#each all.apps as a (a.name)}<label class="check"><input type="checkbox" value={a.name} bind:group={draft.apps} /> {a.name}</label>{:else}<span class="muted">{tr('No app in etc/deployment-apps.')}</span>{/each}
        </fieldset>
        <label class="check"><input type="checkbox" bind:checked={draft.restart} /> {tr('Restart the forwarder when an app changes')}</label>
        {#if !draft.restart}<p class="muted full">{tr('Without a restart, a new app stays idle until the forwarder is restarted by hand.')}</p>{/if}
        <div class="ed-buttons"><button class="primary" disabled={busy}>{tr('Save')}</button><button type="button" disabled={busy} onclick={() => (edited = null)}>{tr('Cancel')}</button></div>
      </form>
    </section>
  {/if}
  <section class="card scroll admin-list">
    {#if !all.classes.length}<p class="muted">{tr('No server class.')}</p>
    {:else}
      <table>
        <thead><tr><th>{tr('Name')}</th><th>{tr('Include')}</th><th>{tr('Leave out')}</th><th>{tr('Apps')}</th><th>{tr('Restart')}</th><th class="num">{tr('Machines')}</th><th></th></tr></thead>
        <tbody>
          {#each all.classes as c (c.name)}
            {@const r = restarts(c, all.apps)}
            <tr>
              <th scope="row">{c.name}{#if c.machineTypesFilter}<br /><small class="muted">{c.machineTypesFilter}</small>{/if}</th>
              <td class="admin-path">{patternsOf(c, 'whitelist').join(', ') || '–'}</td><td class="admin-path">{patternsOf(c, 'blacklist').join(', ') || '–'}</td>
              <td class="admin-path">{all.apps.filter((a) => a.serverclasses.includes(c.name)).map((a) => a.name).join(', ') || '–'}</td>
              <td>{r.all ? tr('Yes') : r.some.join(', ') || tr('No')}</td><td class="num">{members(c)}</td>
              <td class="admin-actions">{#if edit}<button disabled={busy} onclick={() => open(c)}>{tr('Edit')}</button> <button disabled={busy} onclick={() => drop(c)}>{tr('Delete')}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>

  <div class="toolbar">
    <h2>{tr('Apps to deploy')}</h2><span class="spacer"></span>
    {#if edit}
      {#if server.urbex}<label class="button">{tr('Add an app')}<input type="file" accept=".tgz,.spl,.gz,.tar,.zip" disabled={busy} onchange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} /></label>{/if}
      <button disabled={busy} onclick={() => change(reloadDeployment, tr('The apps have been read again.'))}>{tr('Read again')}</button>
    {/if}
  </div>
  <section class="card scroll admin-list">
    <p class="muted">{tr('Here are the folders of etc/deployment-apps on the server. After changing a file there, read them again.')}</p>
    {#if all.apps.length}
      <table>
        <thead><tr><th>{tr('Name')}</th><th>{tr('Classes')}</th></tr></thead>
        <tbody>
          {#each all.apps as a (a.name)}
            <tr><th scope="row">{a.name}</th><td class="admin-path">{a.serverclasses.join(', ') || '–'}{#if a.present === false}{' '}<strong class="fwd-silent">{tr('Folder missing')}</strong>{/if}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}
