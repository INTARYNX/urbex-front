<script>
  import * as splunk from './splunk.js';
  import Search from './Search.svelte';
  import Dashboards from './Dashboards.svelte';
  import Alerts from './Alerts.svelte';
  import { unseen, markSeen, watchAlerts } from './alertWatch.svelte.js';
  import { untrack } from 'svelte';

  const initial = new URLSearchParams(location.hash.slice(1));

  let logged = $state(splunk.hasSession());
  let username = $state('admin');
  let password = $state('');
  let loginError = $state('');

  let page = $state(initial.has('d') ? 'dashboards' : initial.has('alerts') ? 'alerts' : 'search');
  let dashboard = $state(initial.get('d') ?? '');
  let searchHash = $state(initial.has('q') ? location.hash.slice(1) : '');
  let request = $state.raw(null);
  // La recherche reste montée une fois visitée, pour garder ses résultats.
  let searched = $state(!initial.has('d') && !initial.has('alerts'));

  $effect(() => {
    const hash = { search: searchHash, dashboards: String(new URLSearchParams({ d: dashboard })), alerts: 'alerts' }[page];
    history.replaceState(null, '', hash ? `#${hash}` : location.pathname);
  });

  $effect(() => {
    if (!logged) return;
    return untrack(() => watchAlerts({ onopen: () => show('alerts'), onexpired: expired }));
  });

  // Ouvrir la page des alertes remet le compteur à zéro.
  $effect(() => {
    if (page === 'alerts' && (unseen.count || logged)) markSeen();
  });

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

  function openDashboard(name) {
    dashboard = name;
    show('dashboards');
  }

  function openSearch(next) {
    request = next;
    show('search');
  }
</script>

{#if !logged}
  <main class="login">
    <form onsubmit={signIn}>
      <h1>Exploration des journaux</h1>
      <p class="muted">Connexion avec un compte Splunk</p>
      <label>Utilisateur <input bind:value={username} autocomplete="username" required /></label>
      <label>Mot de passe <input type="password" bind:value={password} autocomplete="current-password" required /></label>
      {#if loginError}<p class="error" role="alert">{loginError}</p>{/if}
      <button class="primary">Se connecter</button>
    </form>
  </main>
{:else}
  <header>
    <h1>Exploration des journaux</h1>
    <nav class="tabs">
      <button aria-current={page === 'search' ? 'page' : undefined} onclick={() => show('search')}>Recherche</button>
      <button aria-current={page === 'dashboards' ? 'page' : undefined} onclick={() => show('dashboards')}>Tableaux de bord</button>
      <button aria-current={page === 'alerts' ? 'page' : undefined} onclick={() => show('alerts')}>Alertes{#if unseen.count} <span class="badge" aria-label="{unseen.count} nouveaux déclenchements">{unseen.count}</span>{/if}</button>
    </nav>
    <button onclick={() => expired()}>Se déconnecter</button>
  </header>
  <main>
    {#if searched}
      <div hidden={page !== 'search'}>
        <Search {request} onexpired={expired} onhash={(h) => (searchHash = h)} onopen={openDashboard} />
      </div>
    {/if}
    {#if page === 'dashboards'}
      <Dashboards bind:current={dashboard} onexpired={expired} onsearch={openSearch} />
    {/if}
    {#if page === 'alerts'}
      <Alerts onexpired={expired} onsearch={openSearch} />
    {/if}
  </main>
{/if}
