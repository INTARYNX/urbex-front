<script>
  // Fichiers .conf du serveur, par la même API sur Splunk et sur urbex.
  import { untrack } from 'svelte';
  import { tr } from '../i18n.js';
  import ConfForm from './ConfForm.svelte';
  import ConfList from './ConfList.svelte';
  import Groups from './Groups.svelte';
  import Saml from './Saml.svelte';
  import { apps as readApps, confFiles, createStanza, editStanza, indexes, reloadSignIn, stanzas } from './api.js';
  import { pages } from './catalog.js';
  import { shown } from './conf.js';

  /** `onsaved(restart)` : un changement est fait, qui peut attendre un redémarrage. */
  let { server, guard, onsaved, onsearch } = $props();

  const visible = $derived(pages.filter((p) => shown(p, server)));
  const groups = $derived([...new Set(visible.map((p) => p.group))].map((g) => [g, visible.filter((p) => p.group === g)]));
  let current = $state('server');
  const page = $derived(visible.find((p) => p.id === current) ?? visible[0]);

  let files = $state.raw([]);
  let file = $state('props');
  let apps = $state.raw([]);
  /** Contenu lu, par fichier. */
  let data = $state.raw({});
  let lists = $state.raw({});
  let saved = $state('');

  const list = $derived(page.files ? { file, add: tr('New stanza'), naming: tr('Stanza'), columns: [] } : page.list);

  // Valeurs proposées par certains champs, lues une fois la page ouverte.
  const names = (prefix = '') => (l) => l.map((e) => e.name).filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length));
  const sources = {
    indexes: () => indexes().then((l) => l.map((i) => i.name).filter((n) => !n.startsWith('_'))),
    providers: () => stanzas('federated').then(names('provider://')),
    connections: () => stanzas('db_connections').then(names()),
    identities: () => stanzas('identities').then(names()),
  };

  async function load() {
    const p = page;
    const parts = [...(p.sections ?? []), ...(list ? [list] : [])];
    const wanted = [...new Set(parts.map((s) => s.file))];
    const choices = [...new Set(parts.flatMap((s) => (s.fields ?? []).map((f) => f.from)).filter(Boolean))];
    const [read, offered] = await Promise.all([
      Promise.all(wanted.map(stanzas)),
      Promise.all(choices.map((c) => sources[c]())),
      p.files && !files.length ? confFiles().then((l) => (files = l)) : null,
      apps.length ? null : readApps().then((l) => (apps = [...new Set(['search', ...l.filter((a) => !a.disabled).map((a) => a.name)])])),
    ]);
    if (p !== page) return;
    data = Object.fromEntries(wanted.map((f, i) => [f, read[i]]));
    lists = Object.fromEntries(choices.map((c, i) => [c, offered[i]]));
  }
  $effect(() => {
    // Une autre page, ou un autre fichier.
    void [page, file];
    data = {};
    saved = '';
    untrack(() => guard(load));
  });

  async function changed(what = '') {
    if (page.signin) await reloadSignIn(server);
    await load();
    saved = what;
    await onsaved(page.restart === true || (page.restart === 'splunk' && !server.urbex));
  }

  const ldap = $derived(data.authentication?.findLast((e) => e.name === 'authentication')?.content.authType?.toUpperCase() === 'LDAP');
  const stanzaOf = (s) => data[s.file]?.findLast((e) => e.name === s.stanza) ?? null;
  const save = (s) => async (_, values) => {
    if (!Object.keys(values).length) return (saved = s.title);
    await guard(async () => {
      const old = stanzaOf(s);
      if (old) await editStanza(s.file, old, values);
      else await createStanza(s.file, 'system', s.stanza, values);
      await changed(s.title);
    });
  };
</script>

<div class="conf">
  <nav class="conf-nav" aria-label={tr('Configuration')}>
    {#each groups as [group, list] (group)}
      <h3>{group}</h3>
      {#each list as p (p.id)}<button aria-current={page.id === p.id ? 'page' : undefined} onclick={() => (current = p.id)}>{p.title}</button>{/each}
    {/each}
  </nav>
  <label class="conf-pick">{tr('Settings of')}
    <select bind:value={current}>{#each groups as [group, list] (group)}<optgroup label={group}>{#each list as p (p.id)}<option value={p.id}>{p.title}</option>{/each}</optgroup>{/each}</select>
  </label>
  <div class="conf-page">
    <h2>{page.title}</h2>
    {#if page.help}<p class="muted">{page.help}</p>{/if}
    {#if page.files}
      <label class="conf-file">{tr('File')} <select bind:value={file}>{#each files.length ? files : [file] as f (f)}<option value={f}>{f}.conf</option>{/each}</select></label>
    {/if}
    {#each page.sections ?? [] as s (s.file + s.stanza)}
      {#if data[s.file]}
        {@const old = stanzaOf(s)}
        {#key old}<ConfForm def={s} {server} {lists} {old} title={s.title} onsave={save(s)} />{/key}
        {#if saved === s.title}<p class="conf-saved" role="status">{tr('Saved.')}</p>{/if}
      {:else}<progress aria-label={tr('Loading')}></progress>{/if}
    {/each}
    {#if list && data[list.file]}
      {#key list}<ConfList def={list} {server} entries={data[list.file]} {lists} {apps} {guard} onchange={() => changed()} {onsearch} />{/key}
    {:else if list && !page.sections}<progress aria-label={tr('Loading')}></progress>{/if}
    <!-- Les groupes se relisent à chaque changement de l'annuaire. -->
    {#if page.saml && data.authentication}
      {#key data}<Saml {server} {guard} providers={data.authentication.filter((e) => page.list.match(e.name, e.content))} onchange={() => changed()} />{/key}
    {:else if page.signin && data.authentication}
      {#key data}{#if ldap}<Groups {server} {guard} />{/if}{/key}
    {/if}
  </div>
</div>
