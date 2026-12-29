<script>
  // Forwarders : qui envoie, où le serveur reçoit, et comment raccorder une machine.
  import { tr } from '../i18n.js';
  import { fmtTime } from '../format.js';
  import { collector, forwarders, indexes, inputs, removeInput, saveInput, switchInput } from './api.js';
  import { setup } from './forwarders.js';
  import { fmtSize } from './values.js';

  /** `server` : produit ; `oninputs` ouvre les entrées, où se règle la collecte HTTP. */
  let { can, server, guard, onsearch, oninputs } = $props();

  const PORTS = 'tcp/cooked';
  const TYPES = { urbex: 'urbex', uf: tr('Universal forwarder'), full: 'Splunk', lwf: tr('Light forwarder') };
  // Le port de réception parle le protocole privé de Splunk : urbex ne l'a pas.
  // svelte-ignore state_referenced_locally
  const ports = !server.urbex && can.inputs?.['tcp/raw'];
  // svelte-ignore state_referenced_locally
  const tokens = !!can.inputs?.http;

  let list = $state.raw(null);
  let listening = $state.raw([]);
  let http = $state.raw(null);
  let known = $state.raw([]);
  let names = $state.raw([]);
  let adding = $state(false);
  let port = $state(9997);
  let busy = $state(false);
  let copied = $state('');
  // svelte-ignore state_referenced_locally
  let draft = $state({ kind: tokens ? 'urbex' : 'splunk', host: location.hostname, token: '', verify: true, path: '', index: '', sourcetype: '' });

  const readPorts = async () => (listening = ports ? await inputs(PORTS) : []);
  const readList = async () => (list = await forwarders());
  guard(async () => {
    const [, main, all, idx] = await Promise.all([readPorts(), tokens ? collector() : null, tokens ? inputs('http') : [], indexes()]);
    http = main;
    known = all.filter((t) => !t.disabled && t.token);
    draft.token = known[0]?.token ?? '';
    names = idx.map((i) => i.name).filter((n) => !n.startsWith('_'));
  });
  $effect(() => {
    guard(readList);
    const timer = setInterval(() => !document.hidden && guard(readList), 30000);
    return () => clearInterval(timer);
  });

  const number = (i) => i.name.split(':').pop();
  const open = $derived(listening.filter((i) => !i.disabled));
  const token = $derived(known.find((t) => t.token === draft.token));
  /** Un jeton limité à certains index ne laisse pas le forwarder se faire connaître. */
  const hidden = $derived(draft.kind === 'urbex' && [token?.indexes ?? []].flat().length > 0 && !token.indexes.includes('_internal'));
  const ssl = $derived(['1', 'true'].includes(String(http?.enableSSL)));
  const missing = $derived(draft.kind === 'splunk' ? (ports && !open.length ? tr('Open a receiving port first.') : '') : !tokens ? '' : !http || http.disabled ? tr('HTTP collection is closed: open it first.') : !known.length ? tr('Create a token first.') : '');
  const files = $derived(setup({ ...draft, ssl, port: draft.kind === 'splunk' ? (open.length ? number(open[0]) : 9997) : http?.port }));

  const act = (action) => guard(async () => {
    await action();
    await readPorts();
  });
  async function listen(event) {
    event.preventDefault();
    busy = true;
    await act(() => saveInput(PORTS, {}, { name: port }));
    busy = false;
  }
  const drop = (i) => confirm(tr('Close port {port}? The forwarders that use it stop sending.', { port: number(i) })) && act(() => removeInput(PORTS, i));
  async function copy(name) {
    await navigator.clipboard.writeText(files[name]);
    copied = name;
    setTimeout(() => (copied = ''), 2000);
  }
</script>

<div class="toolbar"><h2>{tr('Machines that send')}</h2><span class="spacer"></span><button onclick={() => (adding = !adding)} aria-expanded={adding}>{tr('Connect a machine')}</button></div>
{#if adding}
  <section class="card">
    <div class="db-form">
      {#if tokens && !server.urbex}
        <label>{tr('Program on the machine')}
          <select bind:value={draft.kind}><option value="splunk">{tr('Universal forwarder')} (Splunk)</option><option value="urbex">urbex-forwarder</option></select>
        </label>
      {/if}
      <label>{tr('Address of this server, seen from the machine')} <input bind:value={draft.host} required autocomplete="off" spellcheck="false" /></label>
      {#if draft.kind === 'urbex'}
        <label>{tr('Token')} <select bind:value={draft.token}>{#each known as t (t.token)}<option value={t.token}>{t.name.replace(/^http:\/\//, '')}</option>{/each}</select></label>
      {/if}
      <label>{tr('Files to read')} <input bind:value={draft.path} placeholder="/var/log/nginx/*.log" autocomplete="off" spellcheck="false" /></label>
      <label>{tr('Index')} <select bind:value={draft.index}><option value="">{tr('Server default')}</option>{#each names as n (n)}<option>{n}</option>{/each}</select></label>
      <label>{tr('Source type')} <input bind:value={draft.sourcetype} placeholder={tr('Automatic')} autocomplete="off" /></label>
      {#if draft.kind === 'urbex' && ssl}<label class="check full"><input type="checkbox" bind:checked={draft.verify} /> {tr('Check the certificate of this server')}</label>{/if}
    </div>
    {#if missing}<p class="error">{missing} <button onclick={oninputs}>{tr('Data inputs')}</button></p>
    {:else}
      <p class="muted">{tr('Put these files in etc/system/local on the machine, then start the forwarder.')}</p>
      {#each ['outputs', 'inputs'] as name (name)}
        {#if name === 'outputs' || draft.path.trim()}
          <div class="fwd-file">
            <div class="toolbar"><strong>{name}.conf</strong><span class="spacer"></span>{#if navigator.clipboard}<button onclick={() => copy(name)}>{copied === name ? tr('Copied') : tr('Copy')}</button>{/if}</div>
            <pre>{files[name]}</pre>
          </div>
        {/if}
      {/each}
      {#if draft.kind === 'urbex' && ssl && draft.verify}<p class="muted">{tr('Also copy etc/auth/cacert.pem of this server to etc/auth/indexer.pem on the machine.')}</p>{/if}
      {#if hidden}<p class="muted">{tr('This token is limited to some indexes: allow it the _internal index too, or the machine will not appear in this list.')}</p>{/if}
    {/if}
  </section>
{/if}
<section class="card scroll admin-list">
  {#if !list}<progress aria-label={tr('Loading')}></progress>
  {:else if !list.length}<p class="muted">{tr('No forwarder in the last 24 hours.')}</p>
  {:else}
    <table>
      <thead><tr><th>{tr('Name')}</th><th>{tr('State')}</th><th>{tr('Address')}</th><th>{tr('Program')}</th><th>{tr('System')}</th><th class="num">{tr('Received in 24 h')}</th><th>{tr('Last news')}</th><th></th></tr></thead>
      <tbody>
        {#each list as f (f.guid)}
          <tr>
            <th scope="row" class="admin-path">{f.hostname}</th>
            <td>{#if f.silent}<strong class="fwd-silent">{tr('Silent')}</strong>{:else}{tr('Active')}{/if}</td>
            <td>{f.ip}{' '}<span class="muted">{f.ssl === 'true' ? tr('encrypted') : tr('not encrypted')}</span></td>
            <td>{TYPES[f.type] ?? f.type} {f.version}</td><td>{f.os} {f.arch}</td>
            <td class="num">{fmtSize(f.mb)}</td><td>{fmtTime(f.last * 1000)}</td>
            <td class="admin-actions"><button onclick={() => onsearch({ query: `index=* host="${f.hostname}"`, earliest: '-24h', latest: 'now' })}>{tr('View events')}</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>
{#if ports}
  <div class="toolbar"><h2>{tr('Receiving ports')}</h2></div>
  <section class="card scroll admin-list">
    <form class="admin-collector" onsubmit={listen} aria-label={tr('Receiving ports')}>
      <label>{tr('Port')} <input type="number" min="1" max="65535" bind:value={port} required /></label>
      <button disabled={busy}>{tr('Open')}</button>
    </form>
    {#if listening.length}
      <table>
        <thead><tr><th>{tr('Port')}</th><th>{tr('Active')}</th><th></th></tr></thead>
        <tbody>
          {#each listening as i (i.name)}
            <tr class:off={i.disabled}>
              <th scope="row">{number(i)}</th>
              <td><input type="checkbox" checked={!i.disabled} aria-label={`${tr('Active')} : ${number(i)}`} onchange={async (e) => { const box = e.currentTarget; if (!(await act(() => switchInput(PORTS, i)))) box.checked = !i.disabled; }} /></td>
              <td class="admin-actions">{#if i.acl?.removable}<button onclick={() => drop(i)}>{tr('Delete')}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}<p class="muted">{tr('No open port: Splunk forwarders cannot send here.')}</p>{/if}
  </section>
{/if}
