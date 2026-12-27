<script>
  import * as splunk from './splunk.js';
  import * as dashboards from './dashboards.js';
  import { RANGES, rangeLabel } from './ranges.js';
  import Panel from './Panel.svelte';
  import Filters from './Filters.svelte';
  import { addTerms } from './requete.js';

  let { current = $bindable(''), onexpired, onsearch } = $props();

  let list = $state.raw([]);
  let loaded = $state(false);
  let error = $state('');
  let saving = $state(false);
  let editing = $state(false);
  let override = $state('');
  let every = $state(0);
  let tick = $state(0);
  let terms = $state('');

  let dashboard = $derived(list.find((d) => d.name === current));

  async function guard(action) {
    error = '';
    try {
      await action();
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  guard(async () => {
    list = await dashboards.list();
    loaded = true;
  });

  $effect(() => {
    if (!every) return;
    const timer = setInterval(() => !document.hidden && tick++, every * 1000);
    return () => clearInterval(timer);
  });

  const replace = (next) => (list = list.map((d) => (d.name === next.name ? next : d)));

  async function update(changes) {
    const previous = dashboard;
    const next = { ...previous, ...changes };
    replace(next);
    saving = true;
    await guard(async () => {
      try {
        await dashboards.save(next);
      } catch (e) {
        replace(previous);
        throw e;
      }
    });
    saving = false;
  }

  const patch = (id, changes) => update({ panels: dashboard.panels.map((p) => (p.id === id ? { ...p, ...changes } : p)) });

  function move(index, step) {
    const panels = [...dashboard.panels];
    [panels[index], panels[index + step]] = [panels[index + step], panels[index]];
    update({ panels });
  }

  function removePanel(panel) {
    if (confirm(`Retirer le panneau « ${panel.title} » ?`)) update({ panels: dashboard.panels.filter((p) => p.id !== panel.id) });
  }

  function createNew() {
    const title = prompt('Nom du tableau de bord')?.trim();
    if (!title) return;
    guard(async () => {
      const created = await dashboards.create(title);
      list = [...list, created];
      current = created.name;
    });
  }

  function removeDashboard() {
    if (!confirm(`Supprimer définitivement « ${dashboard.title} » ?`)) return;
    guard(async () => {
      const { name } = dashboard;
      await dashboards.remove(name);
      list = list.filter((d) => d.name !== name);
      current = '';
      editing = false;
    });
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if !dashboard}
  <div class="toolbar"><h2>Tableaux de bord</h2><button class="primary" onclick={createNew}>Nouveau</button></div>
  {#if !loaded}
    <progress aria-label="Chargement"></progress>
  {:else}
    <ul class="dash-list">
      {#each list as d (d.name)}
        <li><button class="card" onclick={() => (current = d.name)}><strong>{d.title}</strong><span class="muted">{d.panels.length} panneau{d.panels.length > 1 ? 'x' : ''}</span></button></li>
      {:else}
        <li class="muted">Aucun tableau de bord. Créez-en un, ou ajoutez-y un résultat depuis la recherche.</li>
      {/each}
    </ul>
  {/if}
{:else}
  <div class="toolbar">
    <button onclick={() => { current = ''; editing = false; terms = ''; }}>← Liste</button>
    {#if editing}
      <input value={dashboard.title} aria-label="Nom du tableau de bord" onchange={(e) => e.currentTarget.value.trim() && update({ title: e.currentTarget.value.trim() })} />
    {:else}
      <h2>{dashboard.title}</h2>
    {/if}
    <span class="muted" role="status">{saving ? 'Enregistrement…' : ''}</span>
    <span class="spacer"></span>
    <select bind:value={override} aria-label="Période">
      <option value="">Période de chaque panneau</option>
      {#each RANGES as [value, label]}<option {value}>{label}</option>{/each}
    </select>
    <select bind:value={every} aria-label="Actualisation automatique">
      <option value={0}>Sans actualisation</option>
      <option value={30}>Toutes les 30 s</option>
      <option value={60}>Toutes les minutes</option>
    </select>
    <button onclick={() => tick++}>Actualiser</button>
    <button aria-pressed={editing} onclick={() => (editing = !editing)}>{editing ? 'Terminer' : 'Modifier'}</button>
    {#if editing}<button onclick={removeDashboard}>Supprimer le tableau</button>{/if}
  </div>

  {#key dashboard.name}
    <Filters {dashboard} {editing} {saving} onchange={(t) => (terms = t)} onedit={(filters) => update({ filters })} {onexpired} />
  {/key}

  <div class="grid-panels">
    {#each dashboard.panels as panel, i (panel.id)}
      <section class={['card', { wide: !panel.half }]}>
        <div class="panel-head">
          {#if editing}
            <input value={panel.title} aria-label="Titre du panneau" onchange={(e) => patch(panel.id, { title: e.currentTarget.value })} />
          {:else}
            <h2>{panel.title}</h2>
          {/if}
          <span class="muted">{override ? rangeLabel(override, 'now') : rangeLabel(panel.earliest, panel.latest)}</span>
          <button class="link" onclick={() => onsearch({ query: addTerms(panel.query, terms), earliest: override || panel.earliest, latest: override ? 'now' : panel.latest })}>Ouvrir dans la recherche</button>
        </div>
        {#if editing}
          <div class="panel-tools">
            <button disabled={i === 0 || saving} onclick={() => move(i, -1)} aria-label="Monter">↑</button>
            <button disabled={i === dashboard.panels.length - 1 || saving} onclick={() => move(i, 1)} aria-label="Descendre">↓</button>
            <button disabled={saving} onclick={() => patch(panel.id, { half: !panel.half })}>{panel.half ? 'Élargir' : 'Réduire'}</button>
            <button disabled={saving} onclick={() => removePanel(panel)}>Retirer</button>
          </div>
        {/if}
        <Panel {panel} {terms} earliest={override} latest="now" {tick} {onexpired} />
      </section>
    {:else}
      <p class="muted wide">Tableau vide. Lancez une recherche puis « Ajouter à un tableau de bord ».</p>
    {/each}
  </div>
{/if}
