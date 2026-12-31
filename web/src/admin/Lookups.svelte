<script>
  import { confirmed } from '../dialog.js';
  // Lookup tables: send a CSV, replace it, take it back, delete it.
  import { tr, trn } from '../i18n.js';
  import { fmt, fmtTime } from '../format.js';
  import { apps, lookups, readLookup, removeLookup, writeLookup } from './api.js';
  import { decode, readCsv, replaced, tableName, toCsv } from './lookups.js';
  import { fmtBytes, reveal } from './values.js';

  let { server, guard, onsearch } = $props();

  let all = $state.raw(null);
  /** Applications where this account can write; urbex always puts a new table in `search`. */
  let places = $state.raw([]);
  /** Chosen file: `{ file, table }`. */
  let chosen = $state.raw(null);
  let name = $state('');
  let app = $state('search');
  let busy = $state(false);
  let sent = $state(0);
  let over = $state(false);
  let done = $state('');

  const load = async () => (all = await lookups());
  guard(async () => {
    const [list] = await Promise.all([server.urbex ? [{ name: 'search', label: 'search' }] : apps(), load()]);
    places = server.urbex ? list : list.filter((a) => a.acl?.can_write && a.visible && !a.disabled);
    if (!places.some((a) => a.name === app)) app = places[0]?.name ?? '';
  });

  const isCsv = (f) => /\.csv(\.gz)?$/i.test(f.name);
  const full = $derived(/\.csv$/i.test(name.trim()) ? name.trim() : `${name.trim()}.csv`);
  const old = $derived(chosen && all ? replaced(all, full, app) : undefined);
  /** Columns of the old table absent from the new one. */
  const lost = $derived((old?.fields_array ?? []).filter((f) => !chosen.table.fields.includes(f)));

  /** Reads the file; `target`: the table it must replace. */
  async function examine(file, target) {
    if (!file || busy) return;
    chosen = null;
    done = '';
    await guard(async () => {
      if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw new Error(tr('Choose a CSV file.'));
      const table = readCsv(decode(await file.arrayBuffer()));
      name = target?.name ?? tableName(file.name);
      if (target) app = target.acl.app;
      chosen = { file, table };
    });
  }
  const take = (e, target) => { examine(e.currentTarget.files[0], target); e.currentTarget.value = ''; };

  async function send(event) {
    event.preventDefault();
    const { table } = chosen;
    busy = true;
    sent = 0;
    const ok = await guard(async () => {
      await writeLookup(full, old?.acl.app ?? app, table, (part) => (sent = part));
      await load();
    });
    if (ok) {
      done = `${tr('“{name}” is saved.', { name: full })} ${trn(table.rows.length, '{n} row', '{n} rows')}`;
      chosen = null;
    }
    busy = false;
  }

  async function act(action) {
    busy = true;
    done = '';
    await guard(action);
    busy = false;
  }
  const drop = async (f) => await confirmed(tr('Delete the table “{name}”? The searches that use it will fail.', { name: f.name })) && act(async () => {
    await removeLookup(f);
    await load();
  });
  const download = (f) => act(async () => {
    const url = URL.createObjectURL(new Blob([toCsv(await readLookup(f))], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: f.name.replace(/\.gz$/i, '') });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
</script>

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar">
    <h2>{tr('Lookup tables')}</h2><span class="spacer"></span>
    {#if places.length}<label class="button">{tr('Send a CSV file')}<input type="file" accept=".csv,.tsv,.txt" disabled={busy} onchange={(e) => take(e)} /></label>{/if}
  </div>
  {#if done}<p role="status">{done}</p>{/if}
  {#if chosen}
    {@const { fields, rows } = chosen.table}
    <form class="card db-form" onsubmit={send} aria-label={chosen.file.name} {@attach reveal}>
      <h3>{chosen.file.name}</h3>
      <p class="muted full">{trn(rows.length, '{n} row', '{n} rows')} · {trn(fields.length, '{n} column', '{n} columns')}</p>
      <label>{tr('Table name')} <input bind:value={name} required pattern="[\w][\w.\-]*" disabled={busy} autocomplete="off" spellcheck="false" /></label>
      {#if !server.urbex}<label>{tr('App')} <select bind:value={app} disabled={busy}>{#each places as a (a.name)}<option value={a.name}>{a.label || a.name}</option>{/each}</select></label>{/if}
      <div class="scroll full">
        <table>
          <thead><tr>{#each fields as f (f)}<th>{f}</th>{/each}</tr></thead>
          <tbody>{#each rows.slice(0, 5) as row, i (i)}<tr>{#each row as v, j (j)}<td class="conf-cell">{v}</td>{/each}</tr>{/each}</tbody>
        </table>
      </div>
      {#if old}<p class="full"><strong>{tr('Replaces the table “{name}” of the app {app}.', { name: old.name, app: old.acl.app })}</strong>
        {#if lost.length}{tr('Columns that disappear: {list}.', { list: lost.join(', ') })}{/if}
        {#if !old.acl.can_write}{tr('This account cannot change it: choose another name.')}{/if}</p>{/if}
      {#if !server.urbex}<p class="muted full">{tr('Splunk also keeps a copy of the content in its audit log (index _audit).')}</p>{/if}
      <div class="ed-buttons">
        <button class="primary" disabled={busy || (old && !old.acl.can_write)}>{busy ? tr('Sending…') : old ? tr('Replace') : tr('Send')}</button>
        <button type="button" disabled={busy} onclick={() => (chosen = null)}>{tr('Cancel')}</button>
        {#if busy}<progress value={sent} aria-label={tr('Sending…')}></progress>{/if}
      </div>
    </form>
  {:else if places.length}
    <div class="admin-drop" class:over role="region" aria-label={tr('Send a CSV file')} ondragover={(e) => { e.preventDefault(); over = true; }} ondragleave={() => (over = false)} ondrop={(e) => { e.preventDefault(); over = false; examine(e.dataTransfer.files[0]); }}>{tr('Drop a CSV file here. Its first line names the columns.')}</div>
  {/if}
  <section class="card scroll admin-list">
    {#if !all.length}<p class="muted">{tr('No lookup table.')}</p>
    {:else}
      <table>
        <thead><tr><th>{tr('Name')}</th><th>{tr('App')}</th><th>{tr('Columns')}</th><th class="num">{tr('Size')}</th><th>{tr('Changed on')}</th><th></th></tr></thead>
        <tbody>
          {#each all as f (`${f.acl.owner}/${f.acl.app}/${f.name}`)}
            {@const columns = f.fields_array ?? []}
            <tr>
              <th scope="row" class="admin-path">{f.name}</th>
              <td>{f.acl.app}</td>
              <td title={columns.join(', ')}>{columns.slice(0, 6).join(', ')}{columns.length > 6 ? `… (${fmt(columns.length)})` : ''}</td>
              <td class="num">{f.size == null ? '' : fmtBytes(f.size)}</td>
              <td>{f.lastModifiedTime ? fmtTime(f.lastModifiedTime * 1000) : ''}</td>
              <td class="admin-actions">
                {#if isCsv(f)}
                  <button onclick={() => onsearch({ query: `| inputlookup "${f.name}"`, earliest: '-24h', latest: 'now' })}>{tr('View')}</button>
                  <button disabled={busy} onclick={() => download(f)}>{tr('Download')}</button>
                  {#if f.acl.can_write && /\.csv$/i.test(f.name)}<label class="button">{tr('Replace')}<input type="file" accept=".csv,.tsv,.txt" disabled={busy} aria-label={`${tr('Replace')} : ${f.name}`} onchange={(e) => take(e, f)} /></label>{/if}
                {/if}
                {#if f.acl.removable}<button disabled={busy} onclick={() => drop(f)}>{tr('Delete')}</button>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}
