<script>
  import { confirmed } from '../dialog.js';
  // SAML identity provider: import of its metadata, then roles of its groups.
  import { tr } from '../i18n.js';
  import { createStanza, dropSamlGroup, readMetadata, roles, samlGroups, saveSamlGroup } from './api.js';
  import { singleSignOn } from '../splunk.js';
  import { reveal } from './values.js';

  /** `providers`: stanzas already written. `onchange`: rereads the page. */
  let { server, guard, providers, onchange } = $props();

  let importing = $state(false);
  let draft = $state({ name: 'saml', entityId: 'urbex', fqdn: location.origin, metadata: '' });
  let busy = $state(false);
  let all = $state.raw(null);
  let known = $state.raw([]);
  /** Group being set; `{}`: a new one. */
  let edited = $state.raw(null);
  let name = $state('');
  let chosen = $state([]);

  const back = (address) => `${address.replace(/\/+$/, '')}/saml/acs`;
  /** Only urbex publishes its metadata here, and only once SAML is in service. */
  let published = $state(false);
  singleSignOn().then((yes) => (published = yes));
  const load = async () => ([all, known] = await Promise.all([samlGroups(), roles().then((l) => l.map((r) => r.name))]));
  guard(load).then((done) => { if (!done) all = []; });

  async function pick(event) {
    const [file] = event.currentTarget.files;
    if (file) draft.metadata = await file.text();
  }

  async function bring(event) {
    event.preventDefault();
    busy = true;
    const done = await guard(async () => {
      const read = await readMetadata(draft.metadata);
      await createStanza('authentication', 'system', draft.name.trim(), { ...read, entityId: draft.entityId, fqdn: draft.fqdn, redirectPort: 0 });
      await onchange();
    });
    if (done) importing = false;
    busy = false;
  }

  function edit(group) {
    edited = group;
    name = group.name ?? '';
    chosen = [...(group.roles ?? [])];
  }
  async function submit(event) {
    event.preventDefault();
    busy = true;
    const done = await guard(async () => {
      if (!chosen.length) throw new Error(tr('Choose at least one role.'));
      await saveSamlGroup(edited.name, name.trim(), chosen, server);
      await load();
    });
    if (done) edited = null;
    busy = false;
  }
  const drop = async (group) => await confirmed(tr('Delete “{name}”?', { name: group.name })) && guard(async () => {
    await dropSamlGroup(group.name, server);
    await load();
  });
</script>

{#if importing}
  <form class="card db-form" onsubmit={bring} aria-label={tr('Import a provider')} {@attach reveal}>
    <h3>{tr('Import a provider')}</h3>
    <label>{tr('Name')} <input bind:value={draft.name} required pattern="[\w.\-]+" autocomplete="off" spellcheck="false" /></label>
    <label>{tr('Identifier of this service (entityId)')} <input bind:value={draft.entityId} required autocomplete="off" spellcheck="false" /></label>
    <label class="wide">{tr('Address of this interface')} <input type="url" bind:value={draft.fqdn} required autocomplete="off" spellcheck="false" />
      <small class="muted">{tr('Return address to give to the provider: {address}', { address: back(draft.fqdn) })}</small></label>
    <label class="full">{tr('Metadata of the provider (XML)')} <input type="file" accept=".xml,text/xml" onchange={pick} />
      <textarea rows="5" bind:value={draft.metadata} required spellcheck="false" aria-label={tr('Metadata of the provider (XML)')}></textarea></label>
    <div class="ed-buttons">
      <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Import')}</button>
      <button type="button" onclick={() => (importing = false)}>{tr('Cancel')}</button>
    </div>
  </form>
{:else}
  <p><button class:primary={!providers.length} onclick={() => (importing = true)}>{tr('Import a provider')}</button>
    {#if published}<a href="/saml/spmetadata" download="urbex.xml">{tr('Metadata of this service, for the provider')}</a>{/if}</p>
{/if}

<h3>{tr('Groups and roles')}</h3>
<p class="muted">{tr('Someone may sign in when one of their groups gives at least one role. A group named like a role gives that role, except admin and power.')}</p>
{#if !all}<progress aria-label={tr('Loading')}></progress>
{:else}
  <div class="toolbar"><span class="muted">{all.length}</span><span class="spacer"></span><button onclick={() => edit({})}>{tr('New group')}</button></div>
  {#if edited}
    {#key edited}
      <form class="card db-form" onsubmit={submit} aria-label={edited.name ?? tr('New group')} {@attach reveal}>
        <h3>{edited.name ?? tr('New group')}</h3>
        {#if !edited.name}<label>{tr('Name')} <input bind:value={name} required pattern="[^;]+" autocomplete="off" spellcheck="false" /></label>{/if}
        <fieldset class="full"><legend>{tr('Roles')}</legend>
          {#each [...new Set([...known, ...chosen])] as r (r)}<label class="check"><input type="checkbox" value={r} bind:group={chosen} /> {r}</label>{/each}
        </fieldset>
        <div class="ed-buttons">
          <button class="primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
          <button type="button" onclick={() => (edited = null)}>{tr('Cancel')}</button>
        </div>
      </form>
    {/key}
  {/if}
  <section class="card scroll admin-list">
    {#if !all.length}<p class="muted">{tr('Nothing here yet.')}</p>
    {:else}
      <table>
        <thead><tr><th>{tr('Group')}</th><th>{tr('Roles')}</th><th></th></tr></thead>
        <tbody>
          {#each all as g (g.name)}
            <tr><th scope="row">{g.name}</th><td>{g.roles.join(', ')}</td>
              <td class="admin-actions"><button onclick={() => edit(g)}>{tr('Edit')}</button><button onclick={() => drop(g)}>{tr('Delete')}</button></td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}
