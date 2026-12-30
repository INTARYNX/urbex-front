<script>
  import { LANGUAGES, lang, setLanguage, tr, trn } from './i18n.js';
  import * as splunk from './splunk.js';
  import Search from './Search.svelte';
  import Settings from './Settings.svelte';
  import Dashboards from './Dashboards.svelte';
  import Alerts from './Alerts.svelte';
  import Suites from './suite/Suites.svelte';
  import Datasets from './data/Datasets.svelte';
  import Databases from './db/Databases.svelte';
  import { available } from './db/api.js';
  import Admin from './admin/Admin.svelte';
  import { abilities } from './admin/api.js';
  import { unseen, markSeen, watchAlerts } from './alertWatch.svelte.js';
  import { untrack } from 'svelte';

  // Liens d'un message d'alerte, dans la forme de Splunk Web : /app/<app>/@go?sid=… et /app/<app>/alert?s=…
  const sid = /^\/app\/[^/]+\/@go$/.test(location.pathname) && new URLSearchParams(location.search).get('sid');
  if (sid && /^[\w.@-]+$/.test(sid)) history.replaceState(null, '', `/#${new URLSearchParams({ q: `| loadjob ${sid}` })}`);
  else if (/^\/app\/[^/]+\/alert$/.test(location.pathname)) history.replaceState(null, '', '/#alerts');

  // Adresse d'un tableau dans Splunk Web : /en-US/app/<app>/<tableau>?form.x=…
  const [, app, view] = location.pathname.match(/^\/[a-z]{2}-[A-Z]{2}\/app\/([\w.-]+)\/([\w.-]+)$/) ?? [];
  if (view && !location.hash) {
    const asked = new URLSearchParams(location.search);
    if (view !== 'search') asked.set('d', `${app}/${view}`);
    history.replaceState(null, '', `/#${asked}`);
  }

  const ticket = splunk.takeTicket();
  const arrival = ticket ? null : splunk.returning();
  const initial = new URLSearchParams(location.hash.slice(1));

  let logged = $state(!arrival && !ticket && splunk.hasSession());
  /** Le serveur propose la connexion par un fournisseur d'identité. */
  let sso = $state(false);
  /** urbex portable : son icône ouvre une session sans mot de passe. */
  let portable = $state(false);
  let arriving = $state(!!arrival || !!ticket);
  let username = $state('admin');
  let password = $state('');
  let loginError = $state('');

  let page = $state(initial.has('p') ? 'suites' : initial.has('d') ? 'dashboards' : initial.has('data') ? 'datasets' : initial.has('alerts') ? 'alerts' : initial.has('databases') ? 'databases' : initial.has('admin') ? 'admin' : 'search');
  let dashboard = $state(initial.get('d') ?? '');
  let params = $state.raw(new URLSearchParams([...initial].filter(([k]) => k !== 'd')));
  let searchHash = $state(initial.has('q') ? location.hash.slice(1) : '');
  let request = $state.raw(null);
  let suiteAddress = $state(initial.has('p') ? location.hash.slice(1) : 'p=');
  let dataAddress = $state(initial.has('data') ? location.hash.slice(1) : 'data=');
  // La recherche reste montée une fois visitée, pour garder ses résultats.
  let searched = $state(!initial.has('p') && !initial.has('d') && !initial.has('data') && !initial.has('alerts') && !initial.has('databases') && !initial.has('admin'));
  let databases = $state(false);
  /** Ce que le compte peut administrer ; rien, et l'onglet n'apparaît pas. */
  let can = $state.raw(null);
  let section = $state(initial.get('admin') || 'server');

  // Retours du navigateur : chacun rouvre le tableau de son adresse.
  let trip = $state(0);
  let shownHash = $derived({ search: searchHash, dashboards: String(new URLSearchParams([['d', dashboard], ...(dashboard ? params : [])])), alerts: 'alerts', databases: 'databases', admin: `admin=${section}`, suites: suiteAddress, datasets: dataAddress }[page]);
  $effect(() => history.replaceState(null, '', shownHash ? `#${shownHash}` : location.pathname));

  $effect(() => {
    if (!logged) return;
    return untrack(() => watchAlerts({ onopen: () => show('alerts'), onexpired: expired }));
  });

  // L'onglet des bases n'existe que sur urbex, pour qui peut s'en servir.
  $effect(() => {
    if (!logged) return;
    available().catch(() => false).then((yes) => {
      databases = yes;
      if (!yes && page === 'databases') show('search');
    });
  });

  $effect(() => {
    if (!logged) return;
    abilities().catch(() => null).then((a) => {
      can = a && (a.indexes || a.inputs || a.apps || a.lookups || a.config || a.users || a.roles) ? a : null;
      if (!can && page === 'admin') show('search');
    });
  });

  // Ouvrir la page des alertes remet le compteur à zéro.
  $effect(() => {
    if (page === 'alerts' && (unseen.count || logged)) markSeen();
  });

  if (arriving) (ticket ? splunk.useTicket(ticket) : splunk.finishSignOn(arrival)).then(() => (logged = true), (e) => (loginError = e.message)).finally(() => (arriving = false));
  $effect(() => {
    if (logged) return;
    splunk.singleSignOn().then((yes) => (sso = yes));
    splunk.portable().then((yes) => (portable = yes));
  });
  const leave = () => splunk.leaveForSignOn().catch((e) => (loginError = e.message));

  async function signIn(event) {
    event.preventDefault();
    loginError = '';
    try {
      await splunk.login(username, password);
      password = '';
      logged = true;
    } catch (e) {
      loginError = e.message;
    }
  }

  function expired(message = '') {
    splunk.logout();
    logged = false;
    loginError = message;
  }

  function show(next) {
    page = next;
    if (next === 'search') searched = true;
  }

  // Retour et avance du navigateur, et liens entre pages d'une Suite.
  function route() {
    const hash = location.hash.slice(1);
    const next = new URLSearchParams(hash);
    // Un tableau en cours de modification retient la fermeture de l'onglet : le retour aussi.
    if (!window.dispatchEvent(new Event('beforeunload', { cancelable: true })) && !confirm(tr('Leave without saving your changes?'))) {
      return void history.pushState(null, '', `#${shownHash}`);
    }
    if (next.has('p')) {
      suiteAddress = hash;
      show('suites');
    } else if (next.has('d')) {
      dashboard = next.get('d');
      next.delete('d');
      params = next;
      trip++;
      show('dashboards');
    } else if (next.has('data')) {
      dataAddress = hash;
      show('datasets');
    } else if (can && next.has('admin')) {
      section = next.get('admin') || 'server';
      show('admin');
    } else show(next.has('alerts') ? 'alerts' : databases && next.has('databases') ? 'databases' : 'search');
  }

  function openDashboard(name) {
    dashboard = name;
    show('dashboards');
  }

  // Le tableau demandé était une Suite : l'onglet des tableaux revient à sa liste.
  function openSuite(hash) {
    suiteAddress = hash;
    dashboard = '';
    params = new URLSearchParams();
    show('suites');
  }

  const lastSearch = () => {
    const asked = new URLSearchParams(searchHash);
    return { query: asked.get('q') ?? '', range: asked.get('r') ?? '' };
  };

  function openSearch(next) {
    request = next;
    show('search');
  }
</script>

<svelte:window onhashchange={route} />

{#snippet languages()}
  <select aria-label={tr('Language')} value={lang} onchange={(e) => setLanguage(e.currentTarget.value)}>
    {#each Object.entries(LANGUAGES) as [code, name]}<option value={code} lang={code}>{name}</option>{/each}
  </select>
{/snippet}

{#if arriving}<main class="login"><progress aria-label={tr('Loading')}></progress></main>
{:else if !logged}
  <main class="login">
    <form onsubmit={signIn}>
      <h1 class="brand">URBEX</h1>
      <p class="muted">{portable ? tr('Open urbex again from its icon to sign in without a password.') : tr('Sign in with a Splunk account')}</p>
      <label>{tr('User')} <input bind:value={username} autocomplete="username" required /></label>
      <label>{tr('Password')} <input type="password" bind:value={password} autocomplete="current-password" required /></label>
      {#if loginError}<p class="error" role="alert">{loginError}</p>{/if}
      <button class="primary">{tr('Sign in')}</button>
      {#if sso}<button type="button" onclick={leave}>{tr('Single sign-on (SSO)')}</button>{/if}
      {@render languages()}
    </form>
  </main>
{:else}
  <header>
    <h1 class="brand">URBEX</h1>
    <nav class="tabs">
      <button aria-current={page === 'search' ? 'page' : undefined} onclick={() => show('search')}>{tr('Search')}</button>
      <button aria-current={page === 'dashboards' ? 'page' : undefined} onclick={() => show('dashboards')}>{tr('Dashboards')}</button>
      <button aria-current={page === 'datasets' ? 'page' : undefined} onclick={() => show('datasets')}>{tr('Datasets')}</button>
      <button aria-current={page === 'suites' ? 'page' : undefined} onclick={() => show('suites')}>{tr('Suites')}</button>
      <button aria-current={page === 'alerts' ? 'page' : undefined} onclick={() => show('alerts')}>{tr('Alerts')}{#if unseen.count} <span class="badge" aria-label={trn(unseen.count, '{n} new trigger', '{n} new triggers')}>{unseen.count}</span>{/if}</button>
      {#if databases}<button aria-current={page === 'databases' ? 'page' : undefined} onclick={() => show('databases')}>{tr('Databases')}</button>{/if}
      {#if can}<button aria-current={page === 'admin' ? 'page' : undefined} onclick={() => show('admin')}>{tr('Administration')}</button>{/if}
    </nav>
    <div class="account"><Settings {languages} onexpired={expired} /><button onclick={() => expired()}>{tr('Sign out')}</button></div>
  </header>
  <main>
    {#if searched}
      <div hidden={page !== 'search'}>
        <Search {request} onexpired={expired} onhash={(h) => (searchHash = h)} onopen={openDashboard} />
      </div>
    {/if}
    {#if page === 'dashboards'}
      {#key trip}
        <Dashboards bind:current={dashboard} bind:params onexpired={expired} onsearch={openSearch} onsuite={openSuite} />
      {/key}
    {/if}
    {#if page === 'suites'}
      <!-- Une entrée d'historique de plus : le retour revient à la page. -->
      <Suites hash={suiteAddress} onexpired={expired} onsearch={(r) => { history.pushState(null, ''); openSearch(r); }} />
    {/if}
    {#if page === 'datasets'}
      <Datasets hash={dataAddress} onhash={(h) => (dataAddress = h)} onexpired={expired} onsearch={(r) => { history.pushState(null, ''); openSearch(r); }} onopen={openDashboard} />
    {/if}
    {#if page === 'databases' && databases}
      <Databases last={lastSearch()} onexpired={expired} onsearch={openSearch} />
    {/if}
    {#if page === 'admin' && can}
      <Admin {can} bind:section onexpired={expired} onsearch={openSearch} />
    {/if}
    {#if page === 'alerts'}
      <Alerts onexpired={expired} onsearch={openSearch} />
    {/if}
  </main>
{/if}
