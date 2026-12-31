<script>
  import { confirmed } from '../dialog.js';
  // A scheduled read: the query, its pace and the index where its rows go.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import ResultTable from '../ResultTable.svelte';
  import { save } from './api.js';
  import { INTERVALS } from './intervals.js';
  import { previewSearch, restarts, toConf, toForm } from './input.js';

  let { input, draft, connections, indexes, guard, onsaved, onclose } = $props();

  // svelte-ignore state_referenced_locally
  const old = input;
  // svelte-ignore state_referenced_locally
  let form = $state({ ...toForm(old), ...draft });
  // svelte-ignore state_referenced_locally
  form.connection ||= connections[0]?.name ?? '';
  const known = (v) => INTERVALS.some(([i]) => i === v);
  let preset = $state(known(form.interval) ? form.interval : 'other');
  let busy = $state(false);
  let testing = $state(false);
  let result = $state.raw(null);
  let problem = $state('');

  const pick = () => preset !== 'other' && (form.interval = preset);

  async function test() {
    testing = true;
    problem = '';
    result = null;
    try {
      const { sid } = await splunk.runSearch(previewSearch(form), { earliest: '0', latest: 'now' });
      result = await splunk.getResults(sid, 10);
    } catch (e) {
      if (e instanceof splunk.Unauthorized) guard(() => { throw e; });
      else problem = e.message;
    }
    testing = false;
  }

  async function submit(event) {
    event.preventDefault();
    if (restarts(form, old) && !await confirmed(tr('The rows will be read again from “{start}”: those already read will be in the index twice. Continue?', { start: form.start }))) return;
    busy = true;
    await guard(async () => {
      await save('db_inputs', old?.name, toConf(form, old));
      await onsaved();
    });
    busy = false;
  }
</script>

<!-- A list as soon as the trial of the query has given its columns. -->
{#snippet column(key, required)}
  {#if result?.fields.length}
    <select bind:value={form[key]} {required}>
      {#each [...new Set([form[key], ...result.fields])] as f}<option value={f}>{f || tr('Choose…')}</option>{/each}
    </select>
  {:else}
    <input bind:value={form[key]} {required} autocomplete="off" />
  {/if}
{/snippet}

<form class="card db-form" onsubmit={submit} {@attach (node) => { if (draft) node.scrollIntoView({ block: 'start' }); }} aria-label={old ? old.name : tr('New scheduled read')}>
  <h3>{old ? old.name : tr('New scheduled read')}</h3>
  {#if !old}<label>{tr('Name')} <input bind:value={form.name} required pattern="[\w\-][\w.\-]*" title={tr('Letters, digits, _, - and .')} /></label>{/if}
  <label>{tr('Connection')}
    <select bind:value={form.connection} required>{#each connections as c}<option value={c.name}>{c.name}</option>{/each}</select>
  </label>
  <fieldset class="full">
    <legend>{tr('At each run')}</legend>
    <label class="check"><input type="radio" bind:group={form.rising} value={false} /> {tr('Read all rows')}</label>
    <label class="check"><input type="radio" bind:group={form.rising} value={true} /> {tr('Read only the new rows')}</label>
  </fieldset>
  <label class="full">{tr('SQL query')}
    <textarea rows="4" bind:value={form.query} required spellcheck="false" placeholder={form.rising ? 'SELECT * FROM orders WHERE id > ? ORDER BY id' : 'SELECT * FROM orders'}></textarea>
  </label>
  {#if form.rising}
    <p class="muted full">{tr('The ? receives the last value read. Compare it with >, and sort by that column. Choose a column that only grows, such as an identifier.')}</p>
    <label>{tr('Column that grows')} {@render column('column', !old?.tail_rising_column_number)}</label>
    <label>{tr('Start after')} <input bind:value={form.start} required autocomplete="off" /></label>
  {/if}
  <div class="full">
    <button type="button" onclick={test} disabled={testing || !form.query.trim() || !form.connection}>{testing ? tr('Reading…') : tr('Try the query')}</button>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    {#if result}
      <p class="muted" role="status">{result.rows.length ? tr('First rows, nothing is saved:') : tr('The query works, but returns no row.')}</p>
      {#if result.rows.length}<ResultTable fields={result.fields} rows={result.rows} />{/if}
    {/if}
  </div>
  <label>{tr('Frequency')}
    <select bind:value={preset} onchange={pick}>{#each INTERVALS as [v, l]}<option value={v}>{l}</option>{/each}<option value="other">{tr('Other…')}</option></select>
  </label>
  {#if preset === 'other'}<label>{tr('Seconds, or cron')} <input bind:value={form.interval} required placeholder="*/10 8-18 * * *" autocomplete="off" /></label>{/if}
  <label>{tr('Index')}
    <select bind:value={form.index}>{#each [...new Set([form.index, ...indexes])] as i}<option value={i}>{i}</option>{/each}</select>
  </label>
  <label>{tr('Sourcetype')} <input bind:value={form.sourcetype} required placeholder="shop:orders" autocomplete="off" /></label>
  <label>{tr('Time of an event')}
    <select bind:value={form.dated}><option value={false}>{tr('When the row is read')}</option><option value={true}>{tr('A column of the row')}</option></select>
  </label>
  {#if form.dated}
    <label>{tr('Date column')} {@render column('dateColumn', !old?.input_timestamp_column_number)}</label>
    <label>{tr('Format, if the column is text')} <input bind:value={form.dateFormat} placeholder="yyyy-MM-dd HH:mm:ss" autocomplete="off" /></label>
  {/if}
  <div class="ed-buttons">
    <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
    <button type="button" onclick={onclose}>{tr('Cancel')}</button>
  </div>
</form>
