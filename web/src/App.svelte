<script>
  import { confirmed } from './dialog.js';
  import { LANGUAGES, lang, setLanguage, tr, trn } from './i18n.js';
  import * as splunk from './splunk.js';
  import Search from './Search.svelte';
  import Settings from './Settings.svelte';
  import Dashboards from './Dashboards.svelte';
  import Alerts from './Alerts.svelte';
  import Module from './Module.svelte';
  import Suites from './suite/Suites.svelte';
  import Datasets from './data/Datasets.svelte';
  import Databases from './db/Databases.svelte';
  import { available } from './db/api.js';
  import Admin from './admin/Admin.svelte';
  import { abilities } from './admin/api.js';
  import { unseen, markSeen, watchAlerts } from './alertWatch.svelte.js';
  import { untrack } from 'svelte';

  // Links of an alert message, in the form of Splunk Web: /app/<app>/@go?sid=… and /app/<app>/alert?s=…
  const sid = /^\/app\/[^/]+\/@go$/.test(location.pathname) && new URLSearchParams(location.search).get('sid');
  if (sid && /^[\w.@-]+$/.test(sid)) history.replaceState(null, '', `/#${new URLSearchParams({ q: `| loadjob ${sid}` })}`);
  else if (/^\/app\/[^/]+\/alert$/.test(location.pathname)) history.replaceState(null, '', '/#alerts');

  // Address of a dashboard in Splunk Web: /en-US/app/<app>/<dashboard>?form.x=…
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
  /** The server offers login through an identity provider. */
  let sso = $state(false);
  /** Portable urbex: its icon opens a session without a password. */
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
  // The search stays mounted once visited, to keep its results.
  let searched = $state(!initial.has('p') && !initial.has('d') && !initial.has('data') && !initial.has('alerts') && !initial.has('databases') && !initial.has('admin'));
  let databases = $state(false);
  /** What the account may administer; nothing, and the tab does not show. */
  let can = $state.raw(null);
  let section = $state(initial.get('admin') || 'server');
  /** Applications with a menu, and the one a page of which is open. */
  let modules = $state.raw([]);
  let place = $derived(page === 'dashboards' ? dashboard : page === 'suites' ? (new URLSearchParams(suiteAddress).get('p') ?? '') : '');
  let module = $derived(modules.find((m) => place.startsWith(`${m.app}/`)));
  /** Beyond, modules go into a list. */
  const TABS = 4;
  // Only an arrival without an address goes to the account's home.
  let atHome = !location.hash || !!ticket;

  async function loadModules() {
    try {
      const [list, home] = await Promise.all([splunk.listModules(), atHome ? splunk.defaultApp() : '']);
      modules = list;
      const own = atHome && page === 'search' && list.find((m) => m.app === home);
      if (own) enter(own);
    } catch (e) {
      if (e instanceof splunk.Unauthorized) expired(e.message);
      modules = [];
    }
    atHome = false;
  }
  const enter = (m) => (location.hash = m.home.hash);
  $effect(() => {
    if (logged) untrack(loadModules);
  });

  // These tabs find their last page again, unless it belongs to a module: it has its own tab.
  function leaveTo(next) {
    const last = next === 'suites' ? (new URLSearchParams(suiteAddress).get('p') ?? '') : dashboard;
    if (module || modules.some((m) => last.startsWith(`${m.app}/`))) location.hash = next === 'suites' ? 'p=' : 'd=';
    else show(next);
  }

  // Browser back: each entry reopens the dashboard of its address.
  let trip = $state(0);
  let shownHash = $derived({ search: searchHash, dashboards: String(new URLSearchParams([['d', dashboard], ...(dashboard ? params : [])])), alerts: 'alerts', databases: 'databases', admin: `admin=${section}`, suites: suiteAddress, datasets: dataAddress }[page]);
  $effect(() => history.replaceState(null, '', shownHash ? `#${shownHash}` : location.pathname));

  $effect(() => {
    if (!logged) return;
    return untrack(() => watchAlerts({ onopen: () => show('alerts'), onexpired: expired }));
  });

  // The databases tab only exists on urbex, for who can use it.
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

  // Opening the alerts page resets the counter to zero.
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

  // Browser back and forward, and links between pages of a Suite.
  async function route() {
    const hash = location.hash.slice(1);
    const next = new URLSearchParams(hash);
    // A dashboard being edited holds back the closing of the tab: going back too.
    if (!window.dispatchEvent(new Event('beforeunload', { cancelable: true })) && !(await confirmed(tr('Leave without saving your changes?')))) {
      // Another move closed the question: it has its own answer.
      if (location.hash.slice(1) === hash) history.pushState(null, '', `#${shownHash}`);
      return;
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

  // The requested dashboard was a Suite: the dashboards tab goes back to its list.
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

<svelte:window onhashchange={route} onappschange={loadModules} />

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
      <button aria-current={page === 'dashboards' && !module ? 'page' : undefined} onclick={() => leaveTo('dashboards')}>{tr('Dashboards')}</button>
      <button aria-current={page === 'datasets' ? 'page' : undefined} onclick={() => show('datasets')}>{tr('Datasets')}</button>
      <button aria-current={page === 'suites' && !module ? 'page' : undefined} onclick={() => leaveTo('suites')}>{tr('Suites')}</button>
      <button aria-current={page === 'alerts' ? 'page' : undefined} onclick={() => show('alerts')}>{tr('Alerts')}{#if unseen.count} <span class="badge" aria-label={trn(unseen.count, '{n} new trigger', '{n} new triggers')}>{unseen.count}</span>{/if}</button>
      {#if databases}<button aria-current={page === 'databases' ? 'page' : undefined} onclick={() => show('databases')}>{tr('Databases')}</button>{/if}
      {#if can}<button aria-current={page === 'admin' ? 'page' : undefined} onclick={() => show('admin')}>{tr('Administration')}</button>{/if}
      {#if modules.length > TABS}
        <select class="modules" class:on={module} aria-label={tr('Apps')} value={module?.app ?? ''} onchange={(e) => { const m = modules.find((m) => m.app === e.currentTarget.value); e.currentTarget.value = module?.app ?? ''; enter(m); }}>
          <option value="" disabled hidden>{tr('Apps')}</option>
          {#each modules as m (m.app)}<option value={m.app}>{m.label}</option>{/each}
        </select>
      {:else}
        {#each modules as m, i (m.app)}<button class={['module-tab', { first: !i }]} aria-current={module === m ? 'page' : undefined} onclick={() => enter(m)}>{m.label}</button>{/each}
      {/if}
    </nav>
    <div class="account"><Settings {languages} {modules} onexpired={expired} /><button onclick={() => expired()}>{tr('Sign out')}</button></div>
  </header>
  <main>
    {#if module}<Module {module} current={place.slice(module.app.length + 1)} />{/if}
    {#if searched}
      <div hidden={page !== 'search'}>
        <Search {request} onexpired={expired} onhash={(h) => (searchHash = h)} onopen={openDashboard} />
      </div>
    {/if}
    {#if page === 'dashboards'}
      {#key trip}
        <Dashboards module={!!module} bind:current={dashboard} bind:params onexpired={expired} onsearch={openSearch} onsuite={openSuite} />
      {/key}
    {/if}
    {#if page === 'suites'}
      <!-- One more history entry: going back returns to the page. -->
      <Suites module={!!module} hash={suiteAddress} onexpired={expired} onsearch={(r) => { history.pushState(null, ''); openSearch(r); }} />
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
