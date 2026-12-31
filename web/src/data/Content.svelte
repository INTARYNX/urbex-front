<script>
  import { confirmed, typed } from '../dialog.js';
  // Content of a set: its definition, its fields as the events fill them, and the latest events.
  import { tr, trn } from '../i18n.js';
  import { fmt, fmtPercent } from '../format.js';
  import EventList from '../EventList.svelte';
  import ResultTable from '../ResultTable.svelte';
  import { fmtBytes } from '../admin/values.js';
  import { Unauthorized } from '../splunk.js';
  import { accelerate, progress, rows } from './api.js';
  import * as m from './model.js';
  import { events, readSummary, SAMPLE, summary } from './queries.js';

  // `link(parameters)`: address of the explorer.
  let { entry = $bindable(), set, range, writable, busy, guard, save, link } = $props();

  const TYPES = { string: tr('Text'), number: tr('Number'), boolean: tr('Boolean'), ipv4: tr('IPv4 address'), timestamp: tr('Time') };
  const PERIODS = [['-1d', tr('1 day')], ['-7d', tr('7 days')], ['-1mon', tr('1 month')], ['-3mon', tr('3 months')], ['-1y', tr('1 year')], ['', tr('All time')]];

  let seen = $state.raw(null);
  let last = $state.raw(null);
  let error = $state('');
  let state_ = $state.raw(null);
  let hidden = $state(false);
  /** Fields offered: the most filled ones, or all. */
  let every = $state(false);
  /** Definition being edited. */
  let form = $state(null);
  /** Calculated field, new or modified: `{ old, kind, name, type, input, expression }`. */
  let calc = $state(null);
  let test = $state.raw(null);
  let testing = $state(false);

  $effect(() => {
    const stop = new AbortController();
    const get = (query) => rows(query, range, entry.acl.app, stop.signal);
    // The reading also follows the changes of the model.
    void entry.model;
    error = '';
    Promise.all([
      get(summary(entry.name, set)).then((r) => (seen = readSummary(r.rows))),
      get(`${events(entry.name, set)} | head 20`).then((r) => (last = r.rows)),
    ]).catch((e) => {
      if (stop.signal.aborted) return;
      if (e instanceof Unauthorized) guard(() => { throw e; });
      else error = e.message;
    });
    return () => stop.abort();
  });

  $effect(() => {
    if (!entry.acceleration.enabled) return void (state_ = null);
    let timer;
    const look = () => progress(entry).then((p) => {
      state_ = p;
      if (p && !p.error && p.complete < 1) timer = setTimeout(look, 10000);
    }).catch(() => {});
    look();
    return () => clearTimeout(timer);
  });

  let shown = $derived(set.fields.filter((f) => hidden || !f.hidden));
  // The engine adds "is_X" and "is_not_X" itself for each set X.
  let made = $derived(new Set(m.tree(entry.model).flatMap((s) => [`is_${s.name}`, `is_not_${s.name}`])));
  let extra = $derived(seen && set.kind !== 'other' ? Object.values(seen.fields).filter((f) => m.usual(f.name) && !made.has(f.name) && !set.fields.some((x) => x.name === f.name)).sort((a, b) => b.filled - a.filled) : []);
  let kinds = $derived({ Eval: tr('Formula'), Rex: tr('Extraction'), Lookup: tr('Lookup'), GeoIP: tr('Location of an IP address') });

  async function saveForm(event) {
    event.preventDefault();
    const { title, condition, search } = form;
    if (await save((x) => m.editDataset(x, set.name, { title: title.trim(), condition: condition?.trim(), search: search?.trim() }))) form = null;
  }

  const quote = (s) => `"${s.replaceAll('"', '\\"')}"`;
  async function tryCalc() {
    testing = true;
    test = null;
    const made = calc.kind === 'Eval' ? [calc.name] : m.groups(calc.expression);
    const command = calc.kind === 'Eval' ? `eval ${quote(calc.name)}=${calc.expression}` : `rex field=${calc.input || '_raw'} ${quote(calc.expression)}`;
    await guard(async () => {
      if (!made.length) throw new Error(tr('Name at least one group: (?<name>…).'));
      const query = `${events(entry.name, set, true)} | head 200 | ${command} | stats count BY ${made.map(quote).join(' ')} | sort 20 -count`;
      test = await rows(query, range, entry.acl.app);
    });
    testing = false;
  }
  async function saveCalc(event) {
    event.preventDefault();
    const { old, kind, name, type, input, expression } = calc;
    const ok = await save((x) => {
      if (old) {
        m.setExpression(x, set.name, old, expression);
        if (kind === 'Eval') m.editField(x, set.name, old, { type });
      } else if (kind === 'Eval') m.addEval(x, set.name, name, type, expression);
      else m.addRegex(x, set.name, input || '_raw', expression);
    });
    if (ok) calc = test = null;
  }
  const open = (values) => { calc = { old: '', kind: 'Eval', name: '', type: 'string', input: '_raw', expression: '', ...values }; test = null; };
  const rename = async (f) => {
    const title = (await typed(tr('Displayed name of “{name}”', { name: f.name }), f.title))?.trim();
    if (title) save((x) => m.editField(x, set.name, f.name, { displayName: title }));
  };
  const turn = (enabled, since) => guard(async () => (entry = await accelerate(entry, enabled, since)));
</script>

<section class="card">
  {#if form}
    <form class="data-form" onsubmit={saveForm}>
      <label>{tr('Name')} <input bind:value={form.title} required /></label>
      {#if set.kind === 'events'}<label>{tr('Condition')} <textarea rows="2" spellcheck="false" bind:value={form.condition} required></textarea></label>
      {:else}<label>{tr('Search')} <textarea rows="3" spellcheck="false" bind:value={form.search} required></textarea></label>{/if}
      <div class="ed-buttons"><button class="primary" disabled={busy}>{tr('Save')}</button><button type="button" onclick={() => (form = null)}>{tr('Cancel')}</button></div>
    </form>
  {:else}
    <div class="panel-head"><h2>{set.title}</h2>
      {#if writable && ['events', 'search'].includes(set.kind)}<button class="link" onclick={() => (form = { title: set.title, ...(set.kind === 'events' ? { condition: set.condition } : { search: set.search }) })}>{tr('Edit')}</button>{/if}
    </div>
    {#if set.kind === 'transaction'}<p class="muted">{tr('This set groups events into transactions. It is kept as is, but cannot be edited here.')}</p>
    {:else}<code>{set.condition || set.search}</code>{/if}
  {/if}
</section>

{#if error}<p class="error" role="alert">{error}</p>
{:else}
  <section class="card">
    <div class="panel-head"><h2>{tr('Fields')}</h2>
      {#if seen}<span class="muted">{seen.total === SAMPLE ? tr('measured on the last {n} events', { n: fmt(SAMPLE) }) : trn(seen.total, 'measured on {n} event', 'measured on {n} events', { n: fmt(seen.total) })}</span>{/if}
      {#if set.fields.some((f) => f.hidden)}<label class="filter"><input type="checkbox" bind:checked={hidden} /> {tr('Hidden fields')}</label>{/if}
      {#if writable && set.kind === 'events' && !calc}<button class="link" onclick={() => open()}>{tr('Add a calculated field')}</button>{/if}
    </div>
    {#if calc}
      <form class="data-form data-calc" onsubmit={saveCalc}>
        {#if !calc.old}<label>{tr('Kind')} <select bind:value={calc.kind}><option value="Eval">{kinds.Eval}</option><option value="Rex">{kinds.Rex}</option></select></label>{/if}
        {#if calc.kind === 'Eval'}
          <label>{tr('Name')} <input bind:value={calc.name} required pattern="[A-Za-z_][\w]*" title={tr('Letters, digits and underscores.')} disabled={!!calc.old} spellcheck="false" /></label>
          <label>{tr('Type')} <select bind:value={calc.type}>{#each ['string', 'number', 'boolean', 'ipv4'] as t (t)}<option value={t}>{TYPES[t]}</option>{/each}</select></label>
          <label class="full">{tr('Formula')} <textarea rows="2" spellcheck="false" bind:value={calc.expression} required placeholder={'if(status>=500, "error", "ok")'}></textarea></label>
        {:else}
          {#if !calc.old}<label>{tr('From the field')} <input bind:value={calc.input} required spellcheck="false" /></label>{/if}
          <label class="full">{tr('Regular expression')} <textarea rows="2" spellcheck="false" bind:value={calc.expression} required placeholder={'user=(?<user>\\w+)'}></textarea></label>
        {/if}
        <div class="ed-buttons full"><button type="button" disabled={testing || !calc.expression.trim() || (calc.kind === 'Eval' && !calc.name)} onclick={tryCalc}>{tr('Try')}</button><button class="primary" disabled={busy}>{tr('Save')}</button><button type="button" onclick={() => (calc = test = null)}>{tr('Cancel')}</button></div>
        {#if testing}<progress class="full" aria-label={tr('Loading')}></progress>{/if}
        {#if test}<div class="full">{#if test.rows.length}<p class="muted">{tr('Most common values, on the last 200 events:')}</p><ResultTable {...test} />{:else}<p class="muted">{tr('No value on the last 200 events.')}</p>{/if}</div>{/if}
      </form>
    {/if}
    {#if !seen}<progress aria-label={tr('Loading')}></progress>{/if}
    <div class="scroll">
      <table class="data-fields">
        <thead><tr><th>{tr('Name')}</th><th>{tr('Type')}</th><th>{tr('Filled')}</th><th class="num">{tr('Distinct values')}</th><th>{tr('Most common values')}</th><th></th></tr></thead>
        <tbody>
          {#each shown as f (f.path)}
            {@const s = seen?.fields[f.name]}
            <tr class:muted={f.hidden}>
              <td>{#if f.name !== '_time'}<a href={link({ by: f.name })} title={tr('Count by {name}', { name: f.title })}>{f.title}</a>{:else}{f.title}{/if}{#if f.title !== f.name}{' '}<span class="muted">{f.name}</span>{/if}
                {#if f.calc}<div class="muted">{kinds[f.calc.calculationType] ?? f.calc.calculationType}{#if f.calc.expression}{' : '}<code>{f.calc.expression}</code>{/if}</div>{/if}</td>
              <td class="data-type">{#if writable && f.own && f.type in TYPES}<select aria-label={`${tr('Type')} : ${f.title}`} value={f.type} disabled={busy} onchange={(e) => { const type = e.currentTarget.value; save((x) => m.editField(x, set.name, f.name, { type })); }}>{#each ['string', 'number', 'boolean', 'ipv4'] as t (t)}<option value={t}>{TYPES[t]}</option>{/each}</select>{:else}{TYPES[f.type] ?? f.type}{/if}</td>
              <td>{#if seen && !f.name.startsWith('_')}<div class="data-filled" title={fmtPercent(s?.filled ?? 0)}><i style:width={`${(s?.filled ?? 0) * 100}%`}></i></div>{fmtPercent(s?.filled ?? 0)}{/if}</td>
              <td class="num">{s ? `${s.more ? '≥ ' : ''}${fmt(s.distinct)}` : ''}</td>
              <td>{#if f.name !== '_time'}{#each s?.values ?? [] as v, i (i)}<a class="chip" href={link({ is: `${f.name}=${v}` })} title={`${tr('Explore these events')}\n${v}`}>{v}</a>{' '}{/each}{/if}</td>
              <td class="admin-actions">
                {#if writable && f.own}
                  {#if ['Eval', 'Rex'].includes(f.calc?.calculationType)}<button disabled={busy} onclick={() => open({ old: f.name, kind: f.calc.calculationType, name: f.name, type: f.type, input: f.calc.inputField, expression: f.calc.expression })}>{tr('Edit')}</button>{/if}
                  <button disabled={busy} onclick={() => rename(f)}>{tr('Rename')}</button>
                  <button disabled={busy} onclick={async () => await confirmed(tr('Remove the field “{name}”?', { name: f.title })) && save((x) => m.removeField(x, set.name, f.name))}>{tr('Remove')}</button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if writable && extra.length}
      <p class="data-extra"><span class="muted">{tr('Also in the events; click to add:')}</span>
        {#each every ? extra : extra.slice(0, 15) as f (f.name)}<button class="chip" disabled={busy} title={fmtPercent(f.filled)} onclick={() => save((x) => m.addField(x, set.name, f.name, f.number ? 'number' : 'string'))}>+ {f.name}</button>{/each}
        {#if extra.length > 15 && !every}<button class="link" onclick={() => (every = true)}>{tr('Show all {n}', { n: fmt(extra.length) })}</button>{/if}</p>
    {/if}
  </section>

  {#if set.kind === 'events' && set.path === set.root && entry.acl.sharing !== 'user'}
    <section class="card">
      <div class="panel-head"><h2>{tr('Speed')}</h2></div>
      <div class="data-speed">
        <label class="filter"><input type="checkbox" checked={!!entry.acceleration.enabled} disabled={!writable} onchange={(e) => turn(e.currentTarget.checked, entry.acceleration.earliest_time || '-1mon')} /> {tr('Keep a summary, so that exploring stays fast')}</label>
        {#if entry.acceleration.enabled}
          {@const since = entry.acceleration.earliest_time ?? ''}
          <label>{tr('Period covered')} <select value={since} disabled={!writable} onchange={(e) => turn(true, e.currentTarget.value)}>{#each PERIODS.some(([v]) => v === since) ? PERIODS : [[since, since], ...PERIODS] as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></label>
          {#if state_}<span class="muted">{state_.error || tr('{part} ready, {size}', { part: fmtPercent(state_.complete), size: fmtBytes(state_.size) })}</span>{/if}
        {/if}
      </div>
    </section>
  {/if}

  <section class="card events">
    <h2>{tr('Latest events')}</h2>
    {#if last}{#if set.kind === 'events'}<EventList events={last} />{:else}<ResultTable fields={set.fields.map((f) => f.name)} rows={last} />{/if}{:else}<progress aria-label={tr('Loading')}></progress>{/if}
  </section>
{/if}
