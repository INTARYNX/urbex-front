<script>
  // Formulaire d'une stanza : champs décrits par le catalogue, familles de clés, puis toutes les autres.
  import { tr } from '../i18n.js';
  import { confChanges, confDraft, isSecret, shown, tagChanges, tagsOf } from './conf.js';

  /** `old` nul : une nouvelle stanza. `onsave(name, values, app)` rend vrai si le serveur a accepté. */
  let { def, server, old = null, lists = {}, apps = [], title, onsave, oncancel } = $props();

  // svelte-ignore state_referenced_locally
  const content = old?.content ?? {};
  // svelte-ignore state_referenced_locally
  let draft = $state(def.tags ? { values: {}, rows: [] } : confDraft(def, content));
  let tags = $state(tagsOf(content).join(', '));
  let name = $state('');
  // svelte-ignore state_referenced_locally
  let app = $state(def.app ?? 'search');
  let busy = $state(false);

  const families = $derived(def.families ?? []);
  const fields = $derived((def.fields ?? []).filter((f) => shown(f, server, draft.values)));
  const owned = (prefix) => draft.rows.filter((r) => r.prefix === prefix);
  const others = $derived(owned(''));
  const add = (prefix) => draft.rows.push({ prefix, name: '', value: '', old: '' });
  const remove = (row) => (draft.rows = draft.rows.filter((r) => r !== row));

  /** Choix d'une liste ; la valeur en place y reste, même inconnue. */
  function choices(field) {
    const list = (field.from ? lists[field.from] ?? [] : field.options).map((o) => (Array.isArray(o) ? o : [o, o]));
    const now = draft.values[field.key];
    return !now || list.some(([v]) => v === now) ? list : [...list, [now, now]];
  }

  async function submit(event) {
    event.preventDefault();
    const values = def.tags ? tagChanges(content, tags) : confChanges(def, content, draft);
    busy = true;
    await onsave(name.trim(), values, app);
    busy = false;
  }
</script>

{#snippet row(r)}
  <div class="conf-row">
    <input bind:value={r.name} readonly={!!r.old} aria-label={tr('Setting')} placeholder={tr('Name')} autocomplete="off" spellcheck="false" />
    {#if isSecret(r.prefix + r.name)}<input type="password" bind:value={r.value} aria-label={r.name} placeholder={r.old ? tr('Unchanged') : ''} autocomplete="new-password" />
    {:else}<textarea rows="1" bind:value={r.value} aria-label={r.name || tr('Value')} spellcheck="false"></textarea>{/if}
    <button type="button" aria-label={tr('Remove {name}', { name: r.prefix + r.name })} onclick={() => remove(r)}>×</button>
  </div>
{/snippet}

<form class="card db-form" onsubmit={submit} aria-label={title}>
  <h3>{title}</h3>
  {#if !old && def.naming}
    <label>{def.naming} <input bind:value={name} required pattern={def.pattern} placeholder={def.example} autocomplete="off" spellcheck="false" /></label>
    {#if apps.length && !def.app}
      <label>{tr('App')} <select bind:value={app}>{#each apps as a (a)}<option>{a}</option>{/each}</select></label>
    {/if}
  {/if}
  {#if def.tags}<label class="wide">{tr('Tags, separated by commas')} <input bind:value={tags} required={!old} placeholder="production, web" autocomplete="off" /></label>{/if}
  {#each fields as f (f.key)}
    {#if f.type === 'bool'}
      <label>{f.label}
        <select bind:value={draft.values[f.key]}><option value="">{tr('By default')}</option><option value="1">{tr('Yes')}</option><option value="0">{tr('No')}</option></select>
        {#if f.help}<small class="muted">{f.help}</small>{/if}
      </label>
    {:else}
      <label class:wide={f.wide} class:full={f.type === 'long'}>{f.label}
        {#if f.type === 'select'}
          <select bind:value={draft.values[f.key]} required={f.required}><option value="">{f.required ? '' : tr('By default')}</option>{#each choices(f) as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
        {:else if f.type === 'long'}<textarea rows="1" bind:value={draft.values[f.key]} required={f.required} placeholder={f.hint} spellcheck="false"></textarea>
        {:else if isSecret(f.key)}<input type="password" bind:value={draft.values[f.key]} placeholder={content[f.key] ? tr('Unchanged') : ''} autocomplete="new-password" />
        {:else}<input inputmode={f.type === 'number' ? 'numeric' : undefined} bind:value={draft.values[f.key]} required={f.required} placeholder={f.hint} autocomplete="off" spellcheck="false" />{/if}
        {#if f.help}<small class="muted">{f.help}</small>{/if}
      </label>
    {/if}
  {/each}
  {#each families as f (f.prefix)}
    {@const rows = owned(f.prefix)}
    <fieldset class="conf-rows"><legend>{f.label} <button type="button" onclick={() => add(f.prefix)}>{tr('Add')}</button></legend>
      {#each rows as r (r)}{@render row(r)}{/each}
      {#if rows.length && f.hint}<small class="muted">{tr('Example: {example}', { example: f.hint })}</small>{/if}
    </fieldset>
  {/each}
  {#if !def.tags}
    <details class="full" open={!fields.length}>
      <summary>{tr('Other settings')}{#if others.length}{' '}({others.length}){/if}</summary>
      <div class="conf-rows conf-others">{#each others as r (r)}{@render row(r)}{/each}</div>
      <button type="button" onclick={() => add('')}>{tr('Add a setting')}</button>
    </details>
  {/if}
  <div class="ed-buttons">
    <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
    {#if oncancel}<button type="button" onclick={oncancel}>{tr('Cancel')}</button>{/if}
  </div>
</form>
