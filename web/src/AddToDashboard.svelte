<script>
  import * as dashboards from './dashboards.js';

  // search : { query, earliest, latest, kind } de la dernière recherche exécutée.
  let { search, onopen } = $props();

  let open = $state(false);
  let list = $state.raw([]);
  let target = $state('');
  let newTitle = $state('Mon tableau de bord');
  let title = $state('');
  let type = $state('chart');
  let half = $state(true);
  let busy = $state(false);
  let error = $state('');
  let saved = $state.raw(null);

  async function show() {
    error = '';
    saved = null;
    title = search.query;
    type = search.kind === 'events' ? 'events' : 'chart';
    try {
      list = await dashboards.list();
      target = list[0]?.name ?? '';
      open = true;
    } catch (e) {
      error = e.message;
    }
  }

  async function submit(event) {
    event.preventDefault();
    busy = true;
    error = '';
    // Des événements se comptent pour donner une courbe ou un nombre, aussi dans Splunk Web.
    const counting = { chart: ' | timechart count', single: ' | stats count' }[type];
    const query = search.kind === 'events' && counting ? search.query + counting : search.query;
    const panel = { id: dashboards.newId(), title, type, query, earliest: search.earliest, latest: search.latest, half };
    try {
      saved = target ? await dashboards.addPanel(target, panel) : await dashboards.create(newTitle.trim(), [panel]);
      open = false;
    } catch (e) {
      error = e.message;
    }
    busy = false;
  }
</script>

{#if !open}
  <button onclick={show}>Ajouter à un tableau de bord</button>
  {#if saved}<span role="status">Ajouté à <button class="link" onclick={() => onopen(saved.name)}>{saved.title}</button></span>{/if}
{:else}
  <form class="card inline-form" onsubmit={submit}>
    <label>Tableau de bord
      <select bind:value={target}>
        {#each list as d}<option value={d.name}>{d.title}</option>{/each}
        <option value="">Nouveau…</option>
      </select>
    </label>
    {#if !target}<label>Nom <input bind:value={newTitle} required /></label>{/if}
    <label class="grow">Titre du panneau <input bind:value={title} required /></label>
    <label>Affichage
      <select bind:value={type}>
        {#if search.kind === 'events'}
          <option value="events">Événements</option>
          <option value="chart">Courbe du nombre</option>
        {:else}
          <option value="chart">Graphique</option>
          <option value="table">Tableau</option>
        {/if}
        <option value="single">Valeur unique</option>
      </select>
    </label>
    <label>Largeur <select bind:value={half}><option value={true}>Moitié</option><option value={false}>Entière</option></select></label>
    <button class="primary" disabled={busy}>Enregistrer</button>
    <button type="button" onclick={() => (open = false)}>Fermer</button>
  </form>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
