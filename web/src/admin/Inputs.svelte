<script>
  import { confirmed } from '../dialog.js';
  // What the server reads, runs or receives: files, ports, scripts and HTTP collector tokens.
  import { tr } from '../i18n.js';
  import { fmt } from '../format.js';
  import { collector, indexes, inputs, removeInput, saveCollector, saveInput, switchInput } from './api.js';
  import { changed, inputDraft, inputSearch } from './values.js';

  let { can, guard, onsearch } = $props();

  // API parameter → key returned by the server.
  const common = { index: 'index', sourcetype: 'sourcetype' };
  const port = { ...common, connection_host: 'connection_host', host: 'host' };
  const kinds = [
    { id: 'monitor', title: tr('Files and folders'), add: tr('New file or folder'), fields: { ...common, host: 'host', whitelist: 'whitelist', blacklist: 'blacklist' } },
    { id: 'tcp/raw', title: tr('TCP ports'), add: tr('New TCP port'), fields: port, naming: 'dns' },
    { id: 'udp', title: tr('UDP ports'), add: tr('New UDP port'), fields: port, naming: 'ip' },
    { id: 'script', title: tr('Scripts'), add: tr('New script'), fields: { ...common, host: 'host', interval: 'interval' } },
    { id: 'http', title: tr('HTTP tokens'), add: tr('New token'), fields: { ...common, description: 'description' } },
  ].filter((k) => can.inputs[k.id]);

  let all = $state.raw(null);
  let http = $state.raw(null);
  let known = $state.raw([]);
  /** Input being set: `{ kind, old }`, `old` empty for a new one. */
  let edited = $state.raw(null);
  let draft = $state({});
  let opening = $state.raw(null);
  let busy = $state(false);

  const load = async () => {
    const [lists, main, names] = await Promise.all([
      Promise.all(kinds.map((k) => inputs(k.id))),
      can.inputs.http ? collector() : null,
      known.length ? known : indexes().then((l) => l.map((i) => i.name).filter((n) => !n.startsWith('_'))),
    ]);
    known = names;
    http = main;
    all = Object.fromEntries(kinds.map((k, i) => [k.id, lists[i]]));
  };
  guard(load);

  const label = (kind, i) => (kind.id === 'http' ? i.name.replace(/^http:\/\//, '') : i.name);
  const yes = (v) => v === true || ['1', 'true'].includes(String(v));

  function edit(kind, old = {}) {
    edited = { kind, old };
    draft = { ...inputDraft(kind.fields, old), ...(kind.naming && { connection_host: old.connection_host ?? kind.naming }), ...(kind.id === 'http' && { indexes: [...(old.indexes ?? [])], useACK: yes(old.useACK) }), ...(!old.name && { name: '', restrictToHost: '' }) };
  }

  const pick = (name, on) => (draft.indexes = on ? [...draft.indexes, name] : draft.indexes.filter((n) => n !== name));

  async function submit(event) {
    event.preventDefault();
    const { kind, old } = edited;
    busy = true;
    const done = await guard(async () => {
      const before = { ...inputDraft(kind.fields, old), ...(kind.naming && { connection_host: old.connection_host ?? kind.naming }), indexes: old.indexes ?? [], useACK: yes(old.useACK) };
      const values = changed(draft, before);
      if (Array.isArray(values.indexes)) values.indexes = values.indexes.join(',');
      if ('useACK' in values) values.useACK = values.useACK ? 1 : 0;
      // Splunk wants the index along with the list of allowed indexes.
      if ('indexes' in values) values.index = draft.index;
      if (values.index === '') values.index = 'default';
      if (!old.name && kind.id === 'monitor') values['check-path'] = 1;
      if (Object.keys(values).length) await saveInput(kind.id, old, values);
      await load();
    });
    if (done) edited = null;
    busy = false;
  }

  const act = (action) => guard(async () => {
    await action();
    await load();
  });
  const drop = async (kind, i) => await confirmed(tr('Delete the input “{name}”? The events already received stay.', { name: label(kind, i) })) && act(() => removeInput(kind.id, i));
  const close = async () => await confirmed(tr('Close HTTP collection? Every token stops working.')) && act(() => saveCollector({ disabled: 1 }));

  async function open(event) {
    event.preventDefault();
    busy = true;
    if (await act(() => saveCollector({ disabled: 0, port: opening.port, enableSSL: opening.ssl ? 1 : 0 }))) opening = null;
    busy = false;
  }
</script>

{#snippet buttons(cancel)}
  <div class="ed-buttons">
    <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
    <button type="button" onclick={cancel}>{tr('Cancel')}</button>
  </div>
{/snippet}

{#snippet form({ kind, old })}
  <form class="card db-form" onsubmit={submit} aria-label={old.name ? label(kind, old) : kind.add}>
    <h3>{old.name ? label(kind, old) : kind.add}</h3>
    {#if !old.name}
      {#if kind.id === 'monitor'}
        <label class="wide">{tr('Path on the server')} <input bind:value={draft.name} required placeholder="/var/log/nginx/*.log" autocomplete="off" spellcheck="false" /></label>
      {:else if kind.naming}
        <label>{tr('Port')} <input type="number" min="1" max="65535" bind:value={draft.name} required /></label>
        <label>{tr('Only from this sender')} <input bind:value={draft.restrictToHost} placeholder={tr('Any sender')} autocomplete="off" /></label>
      {:else if kind.id === 'script'}
        <label class="wide">{tr('Program on the server')} <input bind:value={draft.name} required placeholder="$SPLUNK_HOME/etc/apps/search/bin/collect.py" autocomplete="off" spellcheck="false" /></label>
        <p class="muted full">{tr('The program must already be in etc/apps/<app>/bin, etc/system/bin or bin/scripts.')}</p>
      {:else}
        <label>{tr('Name')} <input bind:value={draft.name} required pattern="[\w .\-]+" autocomplete="off" /></label>
      {/if}
    {/if}
    <label>{tr('Index')}
      <select bind:value={draft.index}>
        <option value="">{tr('Server default')}</option>
        {#each [...new Set([...known, ...(draft.index ? [draft.index] : [])])] as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
    <label>{tr('Source type')} <input bind:value={draft.sourcetype} placeholder={tr('Automatic')} autocomplete="off" /></label>
    {#if kind.naming}
      <label>{tr('Host name')}
        <select bind:value={draft.connection_host}>
          <option value="ip">{tr('Sender address')}</option><option value="dns">{tr('Sender DNS name')}</option><option value="none">{tr('Fixed value')}</option>
        </select>
      </label>
    {/if}
    {#if kind.id === 'script'}
      <label>{tr('Interval (seconds or cron)')} <input bind:value={draft.interval} required={!old.name} placeholder="60" autocomplete="off" /></label>
    {/if}
    {#if kind.id === 'monitor' || kind.id === 'script' || draft.connection_host === 'none'}
      <label>{kind.naming ? tr('Fixed value') : tr('Host name')} <input bind:value={draft.host} placeholder={tr('Server name')} autocomplete="off" /></label>
    {/if}
    {#if kind.id === 'monitor'}
      <label class="wide">{tr('Only files matching (regular expression)')} <input bind:value={draft.whitelist} placeholder="\.log$" autocomplete="off" spellcheck="false" /></label>
      <label class="wide">{tr('Except files matching (regular expression)')} <input bind:value={draft.blacklist} placeholder="\.gz$" autocomplete="off" spellcheck="false" /></label>
    {:else if kind.id === 'http'}
      <label>{tr('Description')} <input bind:value={draft.description} autocomplete="off" /></label>
      <fieldset class="full"><legend>{tr('Allowed indexes')}</legend>
        {#each [...new Set([...known, ...draft.indexes])] as n (n)}<label class="check"><input type="checkbox" checked={draft.indexes.includes(n)} onchange={(e) => pick(n, e.currentTarget.checked)} /> {n}</label>{/each}
        <p class="muted full">{tr('None checked: every index.')}</p>
      </fieldset>
      <label class="check full"><input type="checkbox" bind:checked={draft.useACK} /> {tr('Confirm receipt (acknowledgements)')}</label>
    {/if}
    {@render buttons(() => (edited = null))}
  </form>
{/snippet}

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  {#each kinds as kind (kind.id)}
    <div class="toolbar"><h2>{kind.title}</h2><span class="spacer"></span><button onclick={() => edit(kind)}>{kind.add}</button></div>
    {#if edited?.kind === kind}{#key edited}{@render form(edited)}{/key}{/if}
    <section class="card scroll admin-list">
      {#if kind.id === 'http' && http}
        <p class="admin-collector">
          {#if http.disabled}{tr('HTTP collection is closed: no token can be used.')}
          {:else}{tr('HTTP collection is open on port {port}.', { port: http.port })} <span class="muted">{yes(http.enableSSL) ? tr('encrypted') : tr('not encrypted')}</span>{/if}
          <span class="spacer"></span>
          <button onclick={() => (opening = { port: http.port, ssl: yes(http.enableSSL) })}>{http.disabled ? tr('Open') : tr('Edit')}</button>
          {#if !http.disabled}<button onclick={close}>{tr('Close')}</button>{/if}
        </p>
        {#if opening}
          <form class="db-form" onsubmit={open} aria-label={tr('HTTP tokens')}>
            <label>{tr('Port')} <input type="number" min="1" max="65535" bind:value={opening.port} required /></label>
            <label class="check"><input type="checkbox" bind:checked={opening.ssl} /> {tr('Encrypted (TLS)')}</label>
            {@render buttons(() => (opening = null))}
          </form>
        {/if}
      {/if}
      {#if !all[kind.id].length}<p class="muted">{tr('Nothing here yet.')}</p>
      {:else}
        <table>
          <thead><tr>
            <th>{kind.id === 'monitor' ? tr('Path on the server') : kind.id === 'script' ? tr('Program on the server') : kind.naming ? tr('Port') : tr('Name')}</th><th>{tr('Index')}</th><th>{tr('Source type')}</th>
            {#if kind.id === 'monitor'}<th class="num">{tr('Files')}</th>{:else if kind.naming}<th>{tr('Sender')}</th>{:else if kind.id === 'script'}<th>{tr('Interval')}</th>{:else}<th>{tr('Token')}</th>{/if}
            <th>{tr('Active')}</th><th></th>
          </tr></thead>
          <tbody>
            {#each all[kind.id] as i (i.name)}
              <tr class:off={i.disabled}>
                <th scope="row" class="admin-path">{kind.naming ? i.name.split(':').pop() : label(kind, i)}</th>
                <td>{i.index === 'default' ? '–' : i.index}</td><td>{i.sourcetype ?? '–'}</td>
                {#if kind.id === 'monitor'}<td class="num">{i.disabled || i.filecount == null ? '–' : fmt(i.filecount)}</td>
                {:else if kind.naming}<td>{i.restrictToHost || tr('Any sender')}</td>
                {:else if kind.id === 'script'}<td>{i.interval ?? '–'}</td>
                {:else}<td>{#if i.token}<details class="admin-token"><summary>{tr('Show the token')}</summary><code>{i.token}</code></details>{/if}</td>{/if}
                <td><input type="checkbox" checked={!i.disabled} aria-label={`${tr('Active')} : ${label(kind, i)}`} onchange={async (e) => { const box = e.currentTarget; if (!(await act(() => switchInput(kind.id, i)))) box.checked = !i.disabled; }} /></td>
                <td class="admin-actions">
                  <button onclick={() => onsearch({ query: inputSearch(kind.id, i), earliest: '-24h', latest: 'now' })}>{tr('View events')}</button>
                  <button onclick={() => edit(kind, i)}>{tr('Edit')}</button>
                  {#if i.acl?.removable}<button onclick={() => drop(kind, i)}>{tr('Delete')}</button>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
  {/each}
{/if}
