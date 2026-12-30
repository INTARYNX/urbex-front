<script>
  // A connection and, if needed, its account.
  import { tr } from '../i18n.js';
  import { zoneNames } from '../zone.js';
  import { save } from './api.js';
  import { defaultPort } from './catalog.js';

  let { connection, identities, guard, onsaved, onclose } = $props();

  // svelte-ignore state_referenced_locally
  const old = connection;
  const on = (v) => [true, 1, '1', 'true'].includes(v);
  let name = $state(old?.name ?? '');
  let type = $state(old?.connection_type ?? 'postgres');
  let host = $state(old?.host ?? '');
  let port = $state(old?.port ?? '');
  let database = $state(old?.database ?? '');
  // svelte-ignore state_referenced_locally
  let identity = $state(old?.identity ?? identities[0]?.name ?? '');
  let account = $state('');
  let username = $state('');
  let password = $state('');
  let ssl = $state(on(old?.jdbcUseSSL));
  let readonly = $state(old ? on(old.readonly) : true);
  let timezone = $state(old?.timezone ?? '');
  const zones = zoneNames(old?.timezone);
  let convert = $state(on(old?.localTimezoneConversionEnabled));
  let busy = $state(false);

  async function submit(event) {
    event.preventDefault();
    busy = true;
    await guard(async () => {
      if (!identity) {
        await save('identities', '', { name: account.trim(), username: username.trim(), password });
        // If what follows fails, the account already exists: do not create it twice.
        identities = [...identities, { name: account.trim() }];
        identity = account.trim();
      }
      const values = { connection_type: type, host: host.trim(), port: String(port ?? '').trim(), database: database.trim(), identity, jdbcUseSSL: ssl, readonly, timezone, localTimezoneConversionEnabled: !!timezone && convert };
      await save('db_connections', old?.name, old ? values : { name: name.trim(), ...values });
      await onsaved(old?.name ?? name.trim());
    });
    busy = false;
  }
</script>

<form class="card db-form" onsubmit={submit} aria-label={old ? old.name : tr('New connection')}>
  <h3>{old ? old.name : tr('New connection')}</h3>
  {#if !old}<label>{tr('Name')} <input bind:value={name} required pattern="[\w\-][\w.\-]*" title={tr('Letters, digits, _, - and .')} /></label>{/if}
  <label>{tr('Database type')}
    <select bind:value={type}>
      <option value="postgres">PostgreSQL</option>
      <option value="generic_mssql">SQL Server</option>
      <option value="oracle_service">{tr('Oracle (service name)')}</option>
      <option value="oracle">{tr('Oracle (SID)')}</option>
      <option value="clickhouse">ClickHouse</option>
      {#if type === 'mssql'}<option value="mssql">SQL Server (jTDS)</option>{/if}
    </select>
  </label>
  <label class="wide">{tr('Host')} <input bind:value={host} required autocomplete="off" /></label>
  <label>{tr('Port')} <input type="number" min="1" max="65535" bind:value={port} placeholder={defaultPort(type, ssl)} /></label>
  <label>{type === 'oracle' ? 'SID' : type === 'oracle_service' ? tr('Service name') : tr('Database')} <input bind:value={database} required autocomplete="off" /></label>
  <label>{tr('Account')}
    <select bind:value={identity}>
      {#each identities as i}<option value={i.name}>{i.name}{i.username ? ` (${i.username})` : ''}</option>{/each}
      <option value="">{tr('New account…')}</option>
    </select>
  </label>
  {#if !identity}
    <label>{tr('Account name')} <input bind:value={account} required pattern="[\w\-][\w.\-]*" title={tr('Letters, digits, _, - and .')} autocomplete="off" /></label>
    <label>{tr('User')} <input bind:value={username} required autocomplete="off" /></label>
    <label>{tr('Password')} <input type="password" bind:value={password} required autocomplete="new-password" /></label>
  {/if}
  <label title={tr('For dates that do not carry their own time zone')}>{tr('Time zone of the dates')}
    <select bind:value={timezone}>
      <option value="">{tr('Server time zone')}</option>
      {#each zones as z}<option value={z}>{z.replaceAll('_', ' ')}</option>{/each}
    </select>
  </label>
  {#if timezone}<label class="check"><input type="checkbox" bind:checked={convert} /> {tr('Also show these dates in server time in searches')}</label>{/if}
  <label class="check"><input type="checkbox" bind:checked={ssl} /> {tr('Encrypt, and check the certificate of the database')}</label>
  <label class="check"><input type="checkbox" bind:checked={readonly} /> {tr('Read only: no search can write to this database')}</label>
  <div class="ed-buttons">
    <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save and test')}</button>
    <button type="button" onclick={onclose}>{tr('Cancel')}</button>
  </div>
</form>
