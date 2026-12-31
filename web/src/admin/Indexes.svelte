<script>
  import { confirmed, typed } from '../dialog.js';
  import { tr } from '../i18n.js';
  import { fmt, fmtTime } from '../format.js';
  import Buckets from './Buckets.svelte';
  import { createIndex, editIndex, indexes, removeIndex } from './api.js';
  import { changed, fmtSize, limits, reveal, tighter, toDays, toGb } from './values.js';

  let { can, guard, onsearch } = $props();

  let all = $state.raw(null);
  let internal = $state(false);
  /** Index being set; `{}`: a new one. */
  let edited = $state.raw(null);
  /** Name of the index whose buckets are being looked at. */
  let opened = $state(null);
  let draft = $state({});
  let busy = $state(false);

  const shown = $derived((all ?? []).filter((i) => internal || !i.name.startsWith('_')));
  const inspected = $derived(all?.find((i) => i.name === opened));
  const load = async () => (all = await indexes());
  guard(load);

  function edit(index) {
    opened = null;
    edited = index;
    draft = index.name
      ? { days: toDays(index.frozenTimePeriodInSecs), gb: toGb(index.maxTotalDataSizeMB), home: toGb(index['homePath.maxDataSizeMB'] ?? 0) || null, cold: toGb(index['coldPath.maxDataSizeMB'] ?? 0) || null, archive: index.coldToFrozenDir ?? '' }
      : { name: '', datatype: 'event', days: null, gb: null, home: null, cold: null, archive: '' };
  }

  async function submit(event) {
    event.preventDefault();
    const values = { ...limits(draft, edited), ...changed({ coldToFrozenDir: draft.archive.trim() }, edited) };
    if (values.coldToFrozenDir === '' && !edited.coldToFrozenScript && !await confirmed(tr('Without an archive folder, the oldest events of “{name}” will be deleted instead of kept. Continue?', { name: edited.name }))) return;
    if (edited.totalEventCount > 0 && tighter(values, edited) && !await confirmed(tr('A lower limit removes the oldest events from “{name}”, usually within minutes. Continue?', { name: edited.name }))) return;
    busy = true;
    const done = await guard(async () => {
      if (!edited.name) await createIndex({ name: draft.name.trim(), datatype: draft.datatype, ...values });
      else if (Object.keys(values).length) await editIndex(edited, values);
      await load();
    });
    if (done) edited = null;
    busy = false;
  }

  async function drop(index) {
    const answer = await typed(tr('This deletes “{name}” and its {n} events for good. Type the name of the index to confirm.', { name: index.name, n: fmt(index.totalEventCount ?? 0) }));
    if (answer === null) return;
    guard(async () => {
      if (answer.trim() !== index.name) throw new Error(tr('The name does not match: nothing was deleted.'));
      await removeIndex(index);
      await load();
    });
  }
</script>

{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar">
    <h2>{tr('Indexes')}</h2><span class="spacer"></span>
    <label><input type="checkbox" bind:checked={internal} /> {tr('Internal indexes')}</label>
    {#if can.indexes}<button onclick={() => edit({})}>{tr('New index')}</button>{/if}
  </div>
  {#if edited}
    {#key edited}
      <form class="card db-form" {@attach reveal} onsubmit={submit} aria-label={edited.name ?? tr('New index')}>
        <h3>{edited.name ?? tr('New index')}</h3>
        {#if !edited.name}
          <label>{tr('Name')} <input bind:value={draft.name} required pattern="[a-z0-9][a-z0-9_\-]*" title={tr('Lower case letters, digits, _ and -')} autocomplete="off" /></label>
          <label>{tr('Content')}
            <select bind:value={draft.datatype}><option value="event">{tr('Events')}</option><option value="metric">{tr('Metrics')}</option></select>
          </label>
        {/if}
        <label>{tr('Keep events for (days)')} <input type="number" min="0.01" step="any" bind:value={draft.days} placeholder={edited.name ? '' : '2184'} /></label>
        <label>{tr('Maximum size (GB)')} <input type="number" min="0.01" step="any" bind:value={draft.gb} placeholder={edited.name ? '' : '488.28'} /></label>
        <label>{tr('Hot and warm buckets, at most (GB)')} <input type="number" min="0" step="any" bind:value={draft.home} placeholder={tr('No limit')} /></label>
        <label>{tr('Cold buckets, at most (GB)')} <input type="number" min="0" step="any" bind:value={draft.cold} placeholder={tr('No limit')} /></label>
        <label class="full">{tr('Archive folder on the server')} <input bind:value={draft.archive} placeholder={edited.coldToFrozenScript ? tr('By a script on the server') : tr('None: the oldest events are deleted')} autocomplete="off" spellcheck="false" /></label>
        <p class="muted full">
          {tr('Beyond the age, the total size or the size of the cold buckets, the oldest events leave the index. Beyond the size of the hot and warm buckets, they only become cold.')}
          {#if draft.archive.trim()}{tr('Those that leave move to the archive folder and can no longer be searched.')}
          {:else if edited.coldToFrozenScript}{tr('A script on the server archives those that leave.')}
          {:else}{tr('Those that leave are deleted.')}{/if}
        </p>
        <div class="ed-buttons">
          <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
          <button type="button" onclick={() => (edited = null)}>{tr('Cancel')}</button>
        </div>
      </form>
    {/key}
  {/if}
  {#if inspected}{#key opened}<Buckets index={inspected} {can} {guard} onclose={() => (opened = null)} onchange={load} />{/key}{/if}
  <section class="card scroll admin-list">
    <table>
      <thead><tr><th>{tr('Name')}</th><th class="num">{tr('Events')}</th><th class="num">{tr('Size')}</th><th class="num">{tr('Limit')}</th><th class="num">{tr('Kept (days)')}</th><th>{tr('Oldest event')}</th><th>{tr('Latest event')}</th><th></th></tr></thead>
      <tbody>
        {#each shown as i (i.name)}
          <tr>
            <th scope="row">
              {#if i.datatype === 'metric'}{i.name} <span class="muted">{tr('metrics')}</span>
              {:else}<button class="link" onclick={() => onsearch({ query: `index=${i.name}`, earliest: '-24h', latest: 'now' })}>{i.name}</button>{/if}
              {#if i.disabled}<span class="muted">{tr('Index turned off')}</span>{/if}
            </th>
            <td class="num">{fmt(i.totalEventCount ?? 0)}</td>
            <td class="num">{fmtSize(i.currentDBSizeMB)}</td>
            <td class="num">{fmtSize(i.maxTotalDataSizeMB)}</td>
            <td class="num">{fmt(toDays(i.frozenTimePeriodInSecs))}</td>
            <td>{i.minTime ? fmtTime(i.minTime) : '–'}</td>
            <td>{i.maxTime ? fmtTime(i.maxTime) : '–'}</td>
            <td class="admin-actions">
              <button aria-pressed={opened === i.name} onclick={() => { edited = null; opened = opened === i.name ? null : i.name; }}>{tr('Buckets')}</button>
              {#if can.indexes}
                <button onclick={() => edit(i)}>{tr('Edit')}</button>
                {#if i.acl?.removable}<button onclick={() => drop(i)}>{tr('Delete')}</button>{/if}
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}
