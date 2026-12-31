<script>
  import { confirmed } from '../dialog.js';
  // External databases of urbex: connections, accounts and scheduled reads.
  import { tr, trn } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { fmt, fmtTime } from '../format.js';
  import { inputStatus, readAll, remove, save, tryConnection } from './api.js';
  import { defaultPort } from './catalog.js';
  import { eventsSearch, paused } from './input.js';
  import { INTERVALS } from './intervals.js';
  import Browse from './Browse.svelte';
  import AccountForm from './AccountForm.svelte';
  import ConnectionForm from './ConnectionForm.svelte';
  import InputForm from './InputForm.svelte';

  /** `last`: the last search made, { query, range }. */
  let { last, onexpired, onsearch } = $props();

  let data = $state.raw(null);
  let indexes = $state.raw([]);
  /** Result of the last trial of each connection, and state of each read. */
  let tests = $state({});
  let runs = $state({});
  /** Connection whose tables are displayed. */
  let browsed = $state('');
  /** Formulaire ouvert : { kind, item, draft }. */
  let open = $state.raw(null);
  let error = $state('');

  const TYPES = { postgres: 'PostgreSQL', generic_mssql: 'SQL Server', mssql: 'SQL Server', oracle: 'Oracle', oracle_service: 'Oracle', clickhouse: 'ClickHouse' };
  const every = (v) => INTERVALS.find(([i]) => i === v)?.[1] ?? (/^\d+$/.test(v) ? trn(Number(v), 'Every {n} second', 'Every {n} seconds') : `cron ${v}`);

  async function guard(action) {
    try {
      await action();
      error = '';
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  async function test(name) {
    tests[name] = { busy: true };
    try {
      tests[name] = { ms: (await tryConnection(name)).ms };
    } catch (e) {
      if (e instanceof splunk.Unauthorized) return onexpired(e.message);
      tests[name] = { error: e.message };
    }
  }

  async function readRuns() {
    const names = data.inputs.filter((i) => !paused(i)).map((i) => i.name);
    runs = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await inputStatus(n)])));
  }

  // Without `guard`: the refresh must not erase a displayed message.
  const poll = () => readRuns().catch((e) => e instanceof splunk.Unauthorized && onexpired(e.message));

  async function load() {
    data = await readAll();
    await readRuns();
  }

  guard(async () => {
    await load();
    for (const c of data.connections) if (!paused(c)) test(c.name);
    indexes = (await splunk.listIndexes()).filter((n) => !n.startsWith('_'));
  });
  $effect(() => {
    const timer = setInterval(() => !document.hidden && data && poll(), 5000);
    return () => clearInterval(timer);
  });

  const edit = (kind, item, draft) => {
    error = '';
    open = { kind, item, draft };
  };
  const close = () => {
    error = '';
    open = null;
  };
  const saved = async () => {
    open = null;
    await load();
  };
  const connectionSaved = async (name) => {
    await saved();
    if (!paused(data.connections.find((c) => c.name === name) ?? {})) test(name);
  };
  // The password of an account changes what its connections give.
  const accountSaved = async (identity) => {
    await saved();
    for (const c of data.connections) if (c.identity === identity && !paused(c)) test(c.name);
  };

  const toggle = (file, item) => guard(async () => {
    await save(file, item.name, { disabled: paused(item) ? 0 : 1 });
    await load();
    if (file === 'db_connections' && paused(item)) test(item.name);
  });

  async function drop(file, name, question) {
    if (!(await confirmed(question))) return;
    guard(async () => {
      await remove(file, name);
      await load();
    });
  }
</script>

{#snippet form(kind, item)}
  {#if open?.kind === kind && open.item?.name === item?.name}
    {#if kind === 'connection'}
      <ConnectionForm connection={item} identities={data.identities} {guard} onsaved={connectionSaved} onclose={close} />
    {:else if kind === 'input'}
      {#key open}<InputForm input={item} draft={open.draft} connections={data.connections} {indexes} {guard} onsaved={saved} onclose={close} />{/key}
    {:else}
      <AccountForm identity={item} {guard} onsaved={() => accountSaved(item?.name)} onclose={close} />
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  {/if}
{/snippet}

{#if error && !open}<p class="error" role="alert">{error}</p>{/if}
{#if !data}
  {#if !error}<progress aria-label={tr('Loading')}></progress>{/if}
{:else}
  <div class="toolbar"><h2>{tr('Connections')}</h2><span class="spacer"></span>
    {#if data.creator}<button onclick={() => edit('connection')}>{tr('New connection')}</button>{/if}
  </div>
  {@render form('connection')}
  {#each data.connections as c (c.name)}
    {@const t = tests[c.name]}
    {#if open?.kind === 'connection' && open.item?.name === c.name}
      {@render form('connection', c)}
    {:else}
      <section class="card">
        <div class="panel-head">
          <h3>{c.name}</h3>
          <span class="muted">{TYPES[c.connection_type] ?? c.connection_type} · {c.host}:{c.port || defaultPort(c.connection_type, [true, 1, '1', 'true'].includes(c.jdbcUseSSL))}{c.database ? `/${c.database}` : ''} · {tr('account {name}', { name: c.identity })}</span>
          <span class="spacer"></span>
          {#if !paused(c)}
            <button aria-expanded={browsed === c.name} onclick={() => (browsed = browsed === c.name ? '' : c.name)}>{tr('Tables')}</button>
            <button onclick={() => test(c.name)} disabled={t?.busy}>{tr('Test')}</button>
          {/if}
          {#if c.writable}
            <button onclick={() => toggle('db_connections', c)}>{paused(c) ? tr('Turn on') : tr('Turn off')}</button>
            <button onclick={() => edit('connection', c)}>{tr('Edit')}</button>
            <button onclick={() => drop('db_connections', c.name, tr('Delete the connection “{name}”?', { name: c.name }))}>{tr('Delete')}</button>
          {/if}
        </div>
        {#if paused(c)}<p class="muted">{tr('Turned off')}</p>
        {:else if t?.busy}<p class="muted" role="status">{tr('Testing…')}</p>
        {:else if t?.error}<p class="error" role="status">{t.error}</p>
        {:else if t}<p class="db-ok" role="status">{tr('Connected in {ms} ms', { ms: fmt(t.ms) })}</p>{/if}
        {#if browsed === c.name && !paused(c)}
          <Browse connection={c} {last} creator={data.creator} {onexpired} onclose={() => (browsed = '')}
            onsearch={(query, earliest = '-24h') => onsearch({ query, earliest, latest: 'now' })} onread={(draft) => edit('input', undefined, draft)} />
        {/if}
      </section>
    {/if}
  {:else}
    <p class="muted">{tr('No connection yet. PostgreSQL, SQL Server, Oracle and ClickHouse are supported.')}</p>
  {/each}

  {#if data.connections.length}
    <div class="toolbar"><h2>{tr('Scheduled reads')}</h2><span class="spacer"></span>
      {#if data.creator}<button onclick={() => edit('input')}>{tr('New scheduled read')}</button>{/if}
    </div>
    {@render form('input')}
    {#each data.inputs as i (i.name)}
      {@const r = runs[i.name] ?? {}}
      {#if open?.kind === 'input' && open.item?.name === i.name}
        {@render form('input', i)}
      {:else}
        <section class="card">
          <div class="panel-head">
            <h3>{i.name}</h3>
            <span class="muted">{i.connection} → index {i.index && i.index !== 'default' ? i.index : 'main'} · {every(i.interval ?? '').toLowerCase()} · {i.mode === 'rising' ? tr('new rows only') : tr('all rows')}</span>
            <span class="spacer"></span>
            <button onclick={() => onsearch({ query: eventsSearch(i), earliest: '0', latest: 'now' })}>{tr('See the events')}</button>
            {#if i.writable}
              <button onclick={() => toggle('db_inputs', i)}>{paused(i) ? tr('Turn on') : tr('Turn off')}</button>
              <button onclick={() => edit('input', i)}>{tr('Edit')}</button>
              <button onclick={() => drop('db_inputs', i.name, tr('Delete the scheduled read “{name}”? The events already in the index stay there.', { name: i.name }))}>{tr('Delete')}</button>
            {/if}
          </div>
          <p><code>{i.query}</code></p>
          {#if paused(i)}<p class="muted">{tr('Turned off')}</p>
          {:else if r.running}<p class="muted">{tr('Reading…')}</p>
          {:else if r.error}<p class="error">{#if r.last_run}{fmtTime(r.last_run)} ·{' '}{/if}{r.error}</p>
          {:else if r.last_run}
            <p class="db-ok">{fmtTime(r.last_run)}{#if r.rows !== undefined}{' '}· {trn(r.rows, '{n} row read', '{n} rows read', { n: fmt(r.rows) })}{/if}{#if r.checkpoint}{' '}· {tr('last value {value}', { value: r.checkpoint })}{/if}</p>
          {:else}<p class="muted">{tr('Not run yet')}</p>{/if}
        </section>
      {/if}
    {:else}
      <p class="muted">{tr('No scheduled read. A read copies the rows of a query into an index, at a regular interval.')}</p>
    {/each}
  {/if}

  {#if data.identities.length || data.creator}
    <div class="toolbar"><h2>{tr('Accounts')}</h2><span class="spacer"></span>
      {#if data.creator}<button onclick={() => edit('account')}>{tr('New account')}</button>{/if}
    </div>
    {@render form('account')}
    {#each data.identities as i (i.name)}
      {#if open?.kind === 'account' && open.item?.name === i.name}
        {@render form('account', i)}
      {:else}
        <section class="card panel-head">
          <h3>{i.name}</h3><span class="muted">{i.username}</span><span class="spacer"></span>
          {#if i.writable}
            <button onclick={() => edit('account', i)}>{tr('Edit')}</button>
            <button onclick={() => drop('identities', i.name, tr('Delete the account “{name}”?', { name: i.name }))}>{tr('Delete')}</button>
          {/if}
        </section>
      {/if}
    {/each}
  {/if}
{/if}
