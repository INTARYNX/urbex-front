<script>
  import * as splunk from './splunk.js';
  import Search from './Search.svelte';
  import Dashboards from './Dashboards.svelte';

  const initial = new URLSearchParams(location.hash.slice(1));

  let logged = $state(splunk.hasSession());
  let username = $state('admin');
  let password = $state('');
  let loginError = $state('');

  let page = $state(initial.has('d') ? 'dashboards' : 'search');
  let dashboard = $state(initial.get('d') ?? '');
  let searchHash = $state(initial.has('d') ? '' : location.hash.slice(1));
  let request = $state.raw(null);
  // La recherche reste montée une fois visitée, pour garder ses résultats.
  let searched = $state(!initial.has('d'));

  $effect(() => {
    const hash = page === 'search' ? searchHash : String(new URLSearchParams({ d: dashboard }));
    history.replaceState(null, '', hash ? `#${hash}` : location.pathname);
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
  </main>
{/if}
