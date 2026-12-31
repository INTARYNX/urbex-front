<script>
  import { confirmed } from '../dialog.js';
  // Settings of the chosen element. Any setting absent from here remains accessible in "XML".
  import { tr, trn } from '../i18n.js';
  import { VISUALS, duplicate, insert, make, optionAt, place, remove, rename, setAttribute, setBody, setOption, setText, setVisual, step, sub, subs, textAt, tokensOf } from './edit.js';
  import Field from './Field.svelte';
  import Rules from './Rules.svelte';
  import SearchFields from './SearchFields.svelte';
  import { CLICK, INPUT_TYPES, OPTIONS, TYPES } from './options.js';

  // `change(f)` applies f to the document; what f returns becomes the chosen element.
  let { doc, node, change, select, add } = $props();

  let raw = $state(null);
  let rawError = $state('');
  let extra = $state('');

  let top = $derived(doc.documentElement);
  let tag = $derived(node?.tagName ?? '');
  let kind = $derived(!node ? 'board' : tag === 'panel' ? 'panel' : tag === 'input' ? 'input' : 'visual');
  let tokens = $derived(tokensOf(doc));
  let known = $derived(Object.keys(tokens).filter((t) => tokens[t].set.length));
  let bases = $derived(subs(top, 'search').map((s) => s.id).filter(Boolean));
  let times = $derived([...doc.querySelectorAll('input[type="time"][token]')].map((i) => i.getAttribute('token')));
  let options = $derived(OPTIONS[tag] ?? []);
  let others = $derived(node ? subs(node, 'option').map((o) => o.getAttribute('name')).filter((n) => n && n !== 'drilldown' && n !== 'charting.drilldown' && !options.some(([k]) => k === n)) : []);

  // Changing element closes the XML editor.
  $effect(() => { node; raw = null; rawError = ''; });

  const text = (name) => (v) => change(() => setText(node, name, v));
  const attribute = (name) => (v) => change(() => setAttribute(node, name, v.trim()));

  const click = $derived(tag === 'chart' && optionAt(node, 'charting.drilldown') ? 'charting.drilldown' : 'drilldown');
  const clickMode = $derived.by(() => {
    if (kind !== 'visual' || tag === 'html') return '';
    if (optionAt(node, click) === 'none') return 'none';
    return subs(node, 'drilldown').some((d) => d.children.length) ? 'custom' : '';
  });
  const setClick = (v) => change(() => {
    setOption(node, click, v === 'none' ? 'none' : tag === 'single' ? 'all' : tag === 'table' ? (optionAt(node, click) === 'row' ? 'row' : 'cell') : '');
    if (v === 'custom') {
      const d = sub(node, 'drilldown') ?? place(node, make(node, 'drilldown'));
      if (!d.children.length) insert(d, make(d, 'set', { token: 'form.' }, '$click.value$'));
    } else if (v === '') for (const d of subs(node, 'drilldown')) remove(d);
  });

  function applyRaw() {
    const parsed = new DOMParser().parseFromString(raw, 'text/xml');
    const wrong = parsed.querySelector('parsererror');
    if (wrong) return void (rawError = wrong.textContent.replace(/\s+/g, ' ').slice(0, 200));
    raw = null;
    change(() => { const next = doc.importNode(parsed.documentElement, true); node.replaceWith(next); return next; });
  }

  function setChoice(i, value, label) {
    change(() => {
      const choice = subs(node, 'choice')[i] ?? place(node, make(node, 'choice'));
      choice.setAttribute('value', value);
      setBody(choice, label || value);
    });
  }
  const setTime = (end) => (v) => change(() => {
    const d = sub(node, 'default') ?? place(node, make(node, 'default'));
    if (!d.children.length) setBody(d, '');
    setText(d, end, v);
  });
  const addBase = () => change(() => {
    let n = 1;
    while (doc.querySelector(`search[id="base${n}"]`)) n++;
    place(top, make(doc, 'search', { id: `base${n}` }, [make(doc, 'query', {}, 'index=* | stats count by host')]));
  });
  const setForm = (v) => change(() => setAttribute(sub(top, 'fieldset'), 'submitButton', v === '1' ? 'true' : 'false'));
</script>

{#snippet moves()}
  <div class="ed-buttons">
    {#if tag === 'panel'}{#each [['left', '←', tr('Move left')], ['right', '→', tr('Move right')]] as [way, sign, name]}<button type="button" aria-label={name} title={name} onclick={() => change(() => step(node, way) && node)}>{sign}</button>{/each}{/if}
    {#each [['up', '↑', tr('Move up')], ['down', '↓', tr('Move down')]] as [way, sign, name]}<button type="button" aria-label={name} title={name} onclick={() => change(() => step(node, way) && node)}>{sign}</button>{/each}
    <button type="button" onclick={() => change(() => duplicate(node))}>{tr('Duplicate')}</button>
    <button type="button" onclick={() => { const parent = tag === 'panel' || tag === 'input' ? null : node.parentElement; change(() => { remove(node); return parent; }); }}>{tr('Delete')}</button>
  </div>
{/snippet}

{#snippet visibility(target)}
  <Field label={tr('Shown when these tokens are set')} value={target.getAttribute('depends') ?? ''} hint="$detail$" onset={(v) => change(() => setAttribute(target, 'depends', v.trim()))} />
  <Field label={tr('Hidden when these tokens are set')} value={target.getAttribute('rejects') ?? ''} hint="$detail$" onset={(v) => change(() => setAttribute(target, 'rejects', v.trim()))} />
{/snippet}

<div class="ed-head">
  <h2>{{ board: tr('Dashboard'), panel: tr('Panel'), input: tr('Input'), visual: TYPES[tag] ?? tag }[kind]}</h2>
  {#if node}<button type="button" class="link" onclick={() => select(tag === 'panel' || tag === 'input' ? null : node.parentElement)}>{tag === 'panel' || tag === 'input' ? tr('Dashboard') : tr('Panel')} ↑</button>{/if}
</div>

{#if raw !== null}
  <textarea class="ed-raw" bind:value={raw} spellcheck="false" aria-label={tr('XML of this element')}></textarea>
  {#if rawError}<p class="error" role="alert">{rawError}</p>{/if}
  <div class="ed-buttons"><button type="button" class="primary" onclick={applyRaw}>{tr('Apply')}</button><button type="button" onclick={() => (raw = null)}>{tr('Cancel')}</button></div>
{:else if kind === 'board'}
  <Field label={tr('Title')} value={textAt(top, 'label')} onset={(v) => change(() => setText(top, 'label', v, { keep: true }))} />
  <Field label={tr('Description')} value={textAt(top, 'description')} onset={(v) => change(() => setText(top, 'description', v))} />
  <Field label={tr('Refresh every (seconds)')} kind="number" value={top.getAttribute('refresh') ?? ''} onset={(v) => change(() => setAttribute(top, 'refresh', v.trim()))} />
  {#if sub(top, 'fieldset')}<Field label={tr('Submit button')} kind="bool" empty="" value={/^(true|1)$/i.test(sub(top, 'fieldset').getAttribute('submitButton') ?? 'true') ? '1' : '0'} onset={setForm} />{/if}
  <h3>{tr('Add')}</h3>
  <div class="ed-buttons">{#each Object.entries(TYPES) as [t, name]}<button type="button" onclick={() => add('panel', t)}>+ {name}</button>{/each}</div>
  <h3>{tr('Add an input')}</h3>
  <div class="ed-buttons">{#each Object.entries(INPUT_TYPES) as [t, name]}<button type="button" onclick={() => add('input', t)}>+ {name}</button>{/each}</div>

  <h3>{tr('Tokens')}</h3>
  {#if !Object.keys(tokens).length}<p class="muted">{tr('None yet. An input or a click sets a token, and searches use it as $name$.')}</p>{/if}
  <ul class="ed-tokens">
    {#each Object.entries(tokens).sort(([a], [b]) => a.localeCompare(b)) as [name, t] (name)}
      <li><code>${name}$</code>
        {#if t.set.length}<span class="muted">{trn(t.used.length, '{n} use', '{n} uses')}</span>{:else}<strong class="ed-warn">{tr('never set')}</strong>{/if}
        {#each [...new Set((t.set.length ? t.set : t.used).map((n) => n.closest('input, panel > *, panel')).filter(Boolean))].slice(0, 3) as where}<button type="button" class="link" onclick={() => select(where)}>{textAt(where, 'label') || textAt(where, 'title') || { ...TYPES, panel: tr('Panel'), input: tr('Input') }[where.tagName] || where.tagName}</button>{/each}
      </li>
    {/each}
  </ul>
  <details><summary>{tr('Tokens set on opening')}</summary>
    {#if sub(top, 'init')}<Rules node={sub(top, 'init')} {change} tokens={known} links={false} />{:else}<button type="button" onclick={() => change(() => { place(top, make(doc, 'init')); })}>+ {tr('Add')}</button>{/if}
  </details>
  <details open={bases.length > 0}><summary>{tr('Shared searches')}</summary>
    {#each subs(top, 'search') as s}
      <div class="ed-group">
        <div class="ed-line"><Field label={tr('Identifier')} value={s.id} onset={(v) => change(() => {
          for (const user of doc.querySelectorAll('search[base]')) if (user.getAttribute('base') === s.id && s.id) user.setAttribute('base', v.trim());
          setAttribute(s, 'id', v.trim());
        })} /><button type="button" class="ed-x" aria-label={tr('Delete')} onclick={() => change(() => { remove(s); })}>×</button></div>
        <SearchFields node={s} own {change} tokens={known} {times} />
      </div>
    {/each}
    <button type="button" onclick={addBase}>+ {tr('Add')}</button>
  </details>
{:else if kind === 'panel'}
  {@render moves()}
  <Field label={tr('Title')} value={textAt(node, 'title')} tokens={known} onset={text('title')} />
  {@render visibility(node)}
  <h3>{tr('Add to this panel')}</h3>
  <div class="ed-buttons">{#each Object.entries(TYPES) as [t, name]}<button type="button" onclick={() => add('visual', t)}>+ {name}</button>{/each}</div>
{:else if kind === 'input'}
  {@render moves()}
  <Field label={tr('Type')} empty="" kind={INPUT_TYPES} value={node.getAttribute('type') ?? 'text'} onset={(v) => change(() => {
    const wasTime = node.getAttribute('type') === 'time';
    node.setAttribute('type', v);
    if (wasTime !== (v === 'time')) for (const d of subs(node, 'default', 'initialValue')) remove(d);
  })} />
  <Field label={tr('Label')} value={textAt(node, 'label')} onset={text('label')} />
  <Field label={tr('Token')} value={node.getAttribute('token') ?? ''} onset={attribute('token')} />
  <Field label={tr('Run searches on change')} kind="bool" value={node.getAttribute('searchWhenChanged') ?? ''} onset={(v) => change(() => setAttribute(node, 'searchWhenChanged', { 1: 'true', 0: 'false' }[v]))} />
  {#if node.getAttribute('type') === 'time'}
    <Field label={tr('Start')} value={textAt(sub(node, 'default'), 'earliest')} hint="-24h@h" onset={setTime('earliest')} />
    <Field label={tr('End')} value={textAt(sub(node, 'default'), 'latest')} hint="now" onset={setTime('latest')} />
  {:else}
    <Field label={tr('Default value')} value={textAt(node, 'default')} onset={text('default')} />
    {#if (node.getAttribute('type') ?? 'text') !== 'text'}
      <h3>{tr('Choices')}</h3>
      {#each subs(node, 'choice') as c, i}
        <div class="ed-line">
          <Field label={tr('Value')} value={c.getAttribute('value') ?? ''} onset={(v) => setChoice(i, v, c.textContent)} />
          <Field label={tr('Label')} value={c.textContent} onset={(v) => setChoice(i, c.getAttribute('value') ?? '', v)} />
          <button type="button" class="ed-x" aria-label={tr('Remove the choice')} onclick={() => change(() => { remove(c); return node; })}>×</button>
        </div>
      {/each}
      <button type="button" onclick={() => setChoice(-1, '', '…')}>+ {tr('Choice')}</button>
      <details open={!!sub(node, 'search')}><summary>{tr('Choices from a search')}</summary>
        <SearchFields {node} {change} tokens={known} {bases} {times} />
        <Field label={tr('Value field')} value={textAt(node, 'fieldForValue')} onset={text('fieldForValue')} />
        <Field label={tr('Label field')} value={textAt(node, 'fieldForLabel')} onset={text('fieldForLabel')} />
        <Field label={tr('Select the first choice')} kind="bool" value={textAt(node, 'selectFirstChoice')} onset={(v) => change(() => setText(node, 'selectFirstChoice', { 1: 'true', 0: 'false' }[v] ?? ''))} />
      </details>
    {/if}
    <details><summary>{tr('Around the value')}</summary>
      <Field label={tr('Prefix')} value={textAt(node, 'prefix')} onset={text('prefix')} />
      <Field label={tr('Suffix')} value={textAt(node, 'suffix')} onset={text('suffix')} />
      {#if ['multiselect', 'checkbox'].includes(node.getAttribute('type'))}
        <Field label={tr('Prefix of each value')} value={textAt(node, 'valuePrefix')} hint={'host="'} onset={text('valuePrefix')} />
        <Field label={tr('Suffix of each value')} value={textAt(node, 'valueSuffix')} hint={'"'} onset={text('valueSuffix')} />
        <Field label={tr('Between values')} value={textAt(node, 'delimiter')} hint=" OR " onset={text('delimiter')} />
      {/if}
    </details>
  {/if}
  <details open={!!sub(node, 'change')}><summary>{tr('On change')}</summary>
    {#if sub(node, 'change')}<Rules node={sub(node, 'change')} {change} tokens={['value', 'label', ...known]} names={known} conditions="value" />{:else}<button type="button" onclick={() => change(() => { place(node, make(node, 'change')); return node; })}>+ {tr('Add')}</button>{/if}
  </details>
  <details><summary>{tr('Visibility')}</summary>{@render visibility(node)}</details>
{:else}
  {@render moves()}
  <Field label={tr('Display')} empty="" kind={VISUALS.includes(tag) ? TYPES : { [tag]: tag, ...TYPES }} value={tag} onset={async (v) => {
    if (tag !== 'html' && v !== 'html' || await confirmed(tr('The content of this element will be replaced. Continue?'))) change(() => setVisual(node, v));
  }} />
  {#if tag === 'html'}
    <Field label="HTML" kind="area" tokens={known} value={node.innerHTML.trim()} onset={(v) => {
      const parsed = new DOMParser().parseFromString(`<html>${v}</html>`, 'text/xml');
      if (parsed.querySelector('parsererror')) return void (rawError = tr('This HTML is not well formed: every tag must be closed.'));
      rawError = '';
      change(() => { node.replaceChildren(...[...parsed.documentElement.childNodes].map((n) => doc.importNode(n, true))); });
    }} />
    {#if rawError}<p class="error" role="alert">{rawError}</p>{/if}
  {:else}
    <Field label={tr('Title')} value={textAt(node, 'title')} tokens={known} onset={text('title')} />
    <h3>{tr('Search')}</h3>
    <SearchFields {node} {change} tokens={known} {bases} {times} />
    <h3>{tr('On click')}</h3>
    <Field label={tr('Action')} empty="" kind={{ '': tr('Open the matching events'), none: tr('Nothing'), custom: tr('My actions') }} value={clickMode} onset={setClick} />
    {#if clickMode !== 'none' && tag === 'table'}<Field label={tr('A click selects')} empty="" kind={{ cell: tr('The cell'), row: tr('The row') }} value={optionAt(node, 'drilldown') === 'row' ? 'row' : 'cell'} onset={(v) => change(() => setOption(node, 'drilldown', v))} />{/if}
    {#if clickMode === 'custom'}<Rules node={sub(node, 'drilldown')} {change} tokens={[...(CLICK[tag] ?? []), ...known]} names={known.map((t) => `form.${t}`)} conditions="field" />{/if}
    <details open><summary>{tr('Options')}</summary>
      {#each options as [name, label, type, hint]}<Field {label} kind={type} {hint} value={optionAt(node, name)} onset={(v) => change(() => setOption(node, name, v.trim()))} />{/each}
      {#each others as name}<Field label={name} value={optionAt(node, name)} onset={(v) => change(() => setOption(node, name, v))} />{/each}
      <Field label={tr('Other option')} value={extra} hint="charting.axisLabelsX…" onset={(v) => { extra = ''; if (v.trim()) change(() => { place(node, make(node, 'option', { name: v.trim() }, '…')); return node; }); }} />
    </details>
  {/if}
  <details><summary>{tr('Visibility')}</summary>{@render visibility(node)}</details>
{/if}

{#if node && raw === null}<p><button type="button" onclick={() => (raw = new XMLSerializer().serializeToString(node))}>XML</button></p>{/if}
