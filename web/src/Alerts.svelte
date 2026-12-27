<script>
  import * as splunk from './splunk.js';
  import { fmt, fmtTime } from './format.js';
  import { FREQUENCIES, WINDOWS, windowSeconds } from './frequencies.js';

  let { onexpired, onsearch } = $props();

  let alerts = $state.raw([]);
  let loaded = $state(false);
  let error = $state('');

  const label = (list, value) => list.find(([v]) => v === value)?.[1] ?? value;
  const disabled = (a) => [true, 1, '1'].includes(a.disabled);

  async function guard(action) {
    try {
      await action();
      error = '';
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  const refresh = () => guard(async () => {
    const list = await splunk.listAlerts();
    alerts = await Promise.all(list.map(async (a) => ({ ...a, fired: await splunk.firedAlerts(a.name) })));
    loaded = true;
  });

  refresh();
  $effect(() => {
    const timer = setInterval(() => !document.hidden && refresh(), 30000);
    return () => clearInterval(timer);
  });

  const toggle = (a) => guard(async () => {
    await splunk.setAlertEnabled(a.name, disabled(a));
    await refresh();
  });

  function remove(a) {
    if (!confirm(`Supprimer l'alerte « ${a.name} » ?`)) return;
    guard(async () => {
      await splunk.deleteAlert(a.name);
      await refresh();
    });
  }

  // Rouvre la recherche sur la fenêtre qui a déclenché l'alerte.
  function inspect(a, time) {
    const length = windowSeconds[a['dispatch.earliest_time']] ?? 900;
    onsearch({ query: a.search.replace(/^search\s+/, ''), earliest: String(time - length), latest: String(time) });
  }
</script>

<div class="toolbar"><h2>Alertes</h2><span class="spacer"></span><button onclick={refresh}>Actualiser</button></div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if !loaded}
  <progress aria-label="Chargement"></progress>
{:else}
  <p class="muted">Les déclenchements sont consignés ici ; aucun courriel ni notification n'est envoyé.</p>
  {#each alerts as a (a.name)}
    <section class="card">
      <div class="panel-head">
        <h2>{a.name}</h2>
        <span class="muted">{disabled(a) ? 'Suspendue' : 'Active'}</span>
        <span class="spacer"></span>
        <button onclick={() => toggle(a)}>{disabled(a) ? 'Activer' : 'Suspendre'}</button>
        <button onclick={() => remove(a)}>Supprimer</button>
      </div>
      <p><code>{a.search}</code></p>
      <p class="muted">Plus de {fmt(Number(a.alert_threshold))} résultat(s) sur la dernière {label(WINDOWS, a['dispatch.earliest_time'])} · {label(FREQUENCIES, a.cron_schedule).toLowerCase()}</p>
      {#if a.fired.length}
        <details>
          <summary>Déclenchée {fmt(a.fired.length)} fois, la dernière le {fmtTime(a.fired[0] * 1000)}</summary>
          <ul>
            {#each a.fired.slice(0, 20) as time}<li><button class="link" onclick={() => inspect(a, time)}>{fmtTime(time * 1000)}</button></li>{/each}
          </ul>
        </details>
      {:else}
        <p class="muted">Jamais déclenchée.</p>
      {/if}
    </section>
  {:else}
    <p class="muted">Aucune alerte. Lancez une recherche puis « Créer une alerte ».</p>
  {/each}
{/if}
