<script>
  // Ajouter à des événements les colonnes d'une table, par une valeur commune.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { fmt } from '../format.js';
  import { RANGES } from '../ranges.js';
  import { RISKY } from '../requete.js';
  import ResultTable from '../ResultTable.svelte';
  import { TRIED, addedField, enrichSearch, fieldsSearch, guess, matchSearch, usable } from './enrich.js';

  let { connection, table, columns, last, onexpired, onsearch, onclose } = $props();

  // svelte-ignore state_referenced_locally
  const { query, range: earlier } = last;
  let search = $state(query && !/^\|\s*dbxquery\b/i.test(query) ? query : 'index=main');
  let range = $state(RANGES.some(([v]) => v === earlier) ? earlier : '-24h');
  let fields = $state.raw(null);
  // svelte-ignore state_referenced_locally
  let column = $state(columns.find((c) => c.key)?.name ?? columns[0]?.name ?? '');
  let field = $state('');
  // svelte-ignore state_referenced_locally
  let added = $state(columns.length <= 8 ? columns.filter((c) => !c.key).map((c) => c.name) : []);
  let busy = $state('');
  let error = $state('');
  let match = $state.raw(null);
  let sample = $state.raw(null);

  let form = $derived({ search, column, field, added: columns.map((c) => c.name).filter((c) => added.includes(c)) });
  let ready = $derived(!!search.trim() && !RISKY.test(search) && !!column && !!field.trim() && form.added.length > 0);
  let result = $derived(ready ? enrichSearch(connection, table, columns, form, fields ?? []) : '');

  const run = async (text, count) => {
    const { sid } = await splunk.runSearch(splunk.normalize(text), { earliest: range, latest: 'now' });
    return splunk.getResults(sid, count);
  };

  async function guard(name, action) {
    error = '';
    if (RISKY.test(search)) return void (error = tr('This search writes or acts: use one that only reads.'));
    busy = name;
    try {
      await action();
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
    busy = '';
  }

  const forget = () => (match = sample = null);

  const readFields = () => guard('fields', async () => {
    forget();
    const { rows } = await run(fieldsSearch(search), 500);
    fields = rows.filter((r) => Number(r.count) > 0 && usable(r.field)).map((r) => r.field);
    if (fields.includes(field)) return;
    const found = guess(table, columns, fields);
    field = found.field;
    if (found.field) column = found.column;
  });

  const attempt = () => guard('try', async () => {
    forget();
    const shown = [...new Set([field, ...form.added.map((c) => addedField(table, c, fields ?? []))])];
    const [counts, rows] = await Promise.all([
      run(matchSearch(connection, table, columns, form), 1),
      run(`${enrichSearch(connection, table, columns, { ...form, search: `${search.trim().replace(/[|\s]+$/, '')} | head 10` }, fields ?? [])} | table ${shown.map((f) => `"${f.replaceAll('"', '\\"')}"`).join(', ')}`, 10),
    ]);
    const [c = {}] = counts.rows;
    match = { total: Number(c.total ?? 0), filled: Number(c.filled ?? 0), matched: Number(c.matched ?? 0) };
    sample = rows;
  });

  const open = (event) => {
    event.preventDefault();
    onsearch(result, range);
  };
</script>

<form class="db-form db-enrich" onsubmit={open} aria-label={tr('Add these columns to events')}>
  <h3>{tr('Add these columns to events')}</h3>
  <label class="full">{tr('Search that gives the events')}
    <textarea rows="2" bind:value={search} onchange={() => { fields = null; forget(); }} required spellcheck="false"></textarea>
  </label>
  <label>{tr('Time range')} <select bind:value={range} onchange={forget}>{#each RANGES as [v, l]}<option value={v}>{l}</option>{/each}</select></label>
  <div class="ed-buttons"><button type="button" onclick={readFields} disabled={!!busy || !search.trim()}>{busy === 'fields' ? tr('Reading…') : tr('Read its fields')}</button></div>
  <label>{tr('Column of the table')}
    <select bind:value={column} onchange={forget}>{#each columns as c}<option value={c.name}>{c.name}</option>{/each}</select>
  </label>
  <label>{tr('Same value in the field')}
    {#if fields?.length}
      <select bind:value={field} onchange={forget} required>
        <option value="">{tr('Choose…')}</option>
        {#each [...new Set([field, ...fields].filter(Boolean))] as f}<option value={f}>{f}</option>{/each}
      </select>
    {:else}
      <input bind:value={field} oninput={forget} required autocomplete="off" />
    {/if}
  </label>
  <fieldset class="full">
    <legend>{tr('Columns to add')}</legend>
    {#each columns as c (c.name)}<label class="check"><input type="checkbox" value={c.name} bind:group={added} onchange={forget} /> {c.name}{#if (fields ?? []).includes(c.name)} <span class="muted">→ {addedField(table, c.name, fields)}</span>{/if}</label>{/each}
  </fieldset>
  {#if fields && !fields.length}<p class="muted full">{tr('This search returns no event in this time range.')}</p>{/if}
  {#if result}<pre class="full"><code>{result}</code></pre>{/if}
  {#if error}<p class="error full" role="alert">{error}</p>{/if}
  {#if match}
    <p class={['full', match.matched ? 'db-ok' : 'error']} role="status">
      {#if !match.total}{tr('This search returns no event in this time range.')}
      {:else}{tr('Of the first {total} events (at most {most}), {filled} have the field “{field}” and {matched} found a row.', { total: fmt(match.total), most: fmt(TRIED), filled: fmt(match.filled), field, matched: fmt(match.matched) })}{/if}
    </p>
  {/if}
  {#if sample?.rows.length}<div class="full"><ResultTable fields={sample.fields} rows={sample.rows} /></div>{/if}
  <div class="ed-buttons">
    <button type="button" onclick={attempt} disabled={!!busy || !ready}>{busy === 'try' ? tr('Testing…') : tr('Try it')}</button>
    <button class="primary" disabled={!ready}>{tr('Open in search')}</button>
    <button type="button" onclick={onclose}>{tr('Cancel')}</button>
  </div>
</form>
