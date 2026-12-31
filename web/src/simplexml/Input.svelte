<script>
  import { tr } from '../i18n.js';
  import { untrack } from 'svelte';
  import TimeRange from '../TimeRange.svelte';
  import { createSearch, useBoard } from './board.svelte.js';
  import { namedRange } from './format.js';

  let { input } = $props();
  const board = useBoard();
  const def = untrack(() => input);
  const { type, token } = def;
  const multiple = ['multiselect', 'checkbox'].includes(type);
  const search = createSearch(board, def.search);

  // A period chosen by hand follows from one page of the app to the next, unlike Splunk, where
  // each page starts again from its default. An address that gives one wins.
  const chosen = `period ${board.app}/${token ?? ''}`;

  const wrap = (v) => (multiple ? [v] : v);

  let value = $state.raw(initial());
  let typed = $state('');

  let choices = $derived.by(() => {
    const list = def.choices.map((c) => ({ value: board.text(c.value), label: board.text(c.label) }));
    const rows = search.data?.rows ?? [];
    const fields = search.data?.fields ?? [];
    const valueField = def.valueField || def.labelField || fields.find((f) => !f.startsWith('_'));
    for (const r of rows) {
      const v = [r[valueField] ?? []].flat()[0];
      if (v !== undefined && !list.some((c) => c.value === v)) list.push({ value: v, label: String([r[def.labelField] ?? v].flat()[0]) });
    }
    return list;
  });
  let label = $derived(board.text(def.label));
  let labels = $derived([value ?? []].flat().map((v) => choices.find((c) => c.value === v)?.label ?? v).join(', '));

  function initial() {
    const url = board.params;
    const key = token ? `form.${token}` : '';
    if (type === 'time') {
      const [e, l] = [url.get(token ? `${key}.earliest` : 'earliest'), url.get(token ? `${key}.latest` : 'latest')];
      if (e !== null || l !== null) return { earliest: e ?? '', latest: l ?? 'now' };
      const last = sessionStorage.getItem(chosen);
      if (last) return JSON.parse(last);
      const d = def.initial ?? def.default;
      if (!d) return { earliest: '-24h@h', latest: 'now' };
      if (d.preset !== undefined) return namedRange(d.preset);
      return { earliest: board.text(d.earliest), latest: board.text(d.latest) };
    }
    if (url.has(key)) return multiple ? url.getAll(key).filter(Boolean) : url.get(key);
    const given = def.initial ?? def.default;
    if (given === undefined) return def.first && def.choices.length ? wrap(def.choices[0].value) : undefined;
    const known = (v) => (def.choices.some((c) => c.value === v) ? v : (def.choices.find((c) => c.label === v)?.value ?? v));
    const text = board.text(given);
    return multiple ? text.split(',').map((s) => s.trim()).filter(Boolean).map(known) : known(type === 'text' ? text : text.trim());
  }

  /** Writes the tokens: "x" with its prefixes, "form.x" as it is. */
  function write() {
    if (type === 'time') {
      const [a, b] = token ? [`${token}.`, `form.${token}.`] : ['', 'form.'];
      for (const k of ['earliest', 'latest']) board.draft[a + k] = board.draft[b + k] = value[k];
      return;
    }
    if (!token) return;
    const empty = value === undefined || (multiple && !value.length && def.default !== '');
    if (empty) {
      delete board.draft[token];
      delete board.draft[`form.${token}`];
      return;
    }
    const inner = multiple ? value.map((v) => def.valuePrefix + v + def.valueSuffix).join(def.delimiter) : value;
    board.draft[token] = multiple && !value.length ? '' : def.prefix + inner + def.suffix;
    board.draft[`form.${token}`] = multiple ? value.join(',') : value;
  }

  const changed = () => def.change.length && board.run(def.change, type === 'time' ? { ...value } : { value: [value ?? ''].flat().join(','), label: labels });

  function commit(next) {
    value = next;
    if (type === 'time') sessionStorage.setItem(chosen, JSON.stringify(next));
    write();
    changed();
    if (def.submits) board.submit();
  }

  untrack(() => {
    write();
    if (!def.search) changed();
    if (token) board.inputs[token] = receive;
  });

  // Another part of the dashboard has written "form.x".
  function receive(v, name) {
    if (type === 'time') {
      const end = name.endsWith('.latest') ? 'latest' : 'earliest';
      value = { ...value, [end]: v ?? '' };
    } else value = v === undefined ? undefined : multiple ? String(v).split(',').filter(Boolean) : String(v);
    write();
    if (type !== 'time') changed();
    if (def.submits) board.submit();
  }

  // Once the list is loaded: first value, or value given by its label.
  let ready = false;
  $effect(() => {
    if (!def.search || !search.data) return;
    choices;
    untrack(() => {
      if ((value === undefined || (multiple && !value.length)) && def.first && choices.length) return commit(wrap(choices[0].value));
      const byLabel = !multiple && value !== undefined && !choices.some((c) => c.value === value) && choices.find((c) => c.label === value);
      if (byLabel) return commit(byLabel.value);
      if (!ready) changed();
      ready = true;
    });
  });

  const toggle = (v, checked) => {
    const now = value ?? [];
    let next = checked ? [...now, v] : now.filter((x) => x !== v);
    // "All" and a precise choice exclude each other.
    if (checked && v === '*') next = ['*'];
    else if (checked) next = next.filter((x) => x !== '*');
    commit(next);
  };

  let shownChoices = $derived(typed ? choices.filter((c) => c.label.toLowerCase().includes(typed.toLowerCase())) : choices);
</script>

{#if board.shown(def)}
  <div class={['sx-input input', type, `input-${type}`]} id={def.id || undefined}>
    {#if type === 'time'}
      <TimeRange {value} {label} onchange={commit} />
    {:else if type === 'text'}
      <label>{label}<input value={value ?? ''} onchange={(e) => commit(e.currentTarget.value)} /></label>
    {:else if type === 'dropdown'}
      <label>{label}
        <select value={value ?? ''} onchange={(e) => commit(e.currentTarget.value)}>
          {#if value === undefined || !choices.some((c) => c.value === value)}<option value={value ?? ''}>{value ?? (search.status === 'running' ? tr('Loading…') : tr('Choose…'))}</option>{/if}
          {#each choices as c}<option value={c.value}>{c.label}</option>{/each}
        </select>
      </label>
    {:else if type === 'multiselect'}
      <span class="sx-label">{label}</span>
      <details class="sx-multi">
        <summary>{value?.length ? labels : 'Choisir…'}</summary>
        <div class="card">
          {#if choices.length > 8 || def.custom}
            <input placeholder={def.custom ? tr('Filter or add') : tr('Filter')} aria-label={tr('Filter {name}', { name: label })} bind:value={typed}
              onkeydown={(e) => { if (e.key === 'Enter' && def.custom && typed.trim()) { toggle(typed.trim(), true); typed = ''; } }} />
          {/if}
          {#each shownChoices.slice(0, 200) as c}
            <label class="sx-check"><input type="checkbox" checked={value?.includes(c.value)} onchange={(e) => toggle(c.value, e.currentTarget.checked)} />{c.label}</label>
          {/each}
        </div>
      </details>
    {:else if type === 'link'}
      <span class="sx-label">{label}</span>
      <span class="sx-links">{#each choices as c}<button type="button" aria-pressed={value === c.value} onclick={() => commit(c.value)}>{c.label}</button>{/each}</span>
    {:else if type === 'radio' || type === 'checkbox'}
      <fieldset>
        <legend>{label}</legend>
        {#each choices as c}
          <label class="sx-check">
            {#if type === 'radio'}<input type="radio" name="sx-{token}" checked={value === c.value} onchange={() => commit(c.value)} />
            {:else}<input type="checkbox" checked={value?.includes(c.value)} onchange={(e) => toggle(c.value, e.currentTarget.checked)} />{/if}
            {c.label}
          </label>
        {/each}
      </fieldset>
    {:else}
      <span class="muted">{tr('Input “{type}” is not supported', { type })}</span>
    {/if}
    {#if search.status === 'error'}<span class="error" title={search.error}>{tr('list unavailable')}</span>{/if}
  </div>
{/if}
