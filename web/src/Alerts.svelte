<script>
  import { confirmed } from './dialog.js';
  import { tr, trn } from './i18n.js';
  import * as splunk from './splunk.js';
  import { fmt, fmtTime } from './format.js';
  import { FREQUENCIES, SILENCES, WINDOWS, windowSeconds } from './frequencies.js';

  let { onexpired, onsearch } = $props();

  let alerts = $state.raw([]);
  let loaded = $state(false);
  let error = $state('');
  let permission = $state(globalThis.Notification?.permission ?? 'unsupported');

  const allow = async () => (permission = await Notification.requestPermission());

  const label = (list, value) => list.find(([v]) => v === value)?.[1] ?? value;
  const on = (v) => [true, 1, '1', 'true'].includes(v);
  const disabled = (a) => on(a.disabled);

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

  async function remove(a) {
    if (!await confirmed(tr('Delete the alert “{name}”?', { name: a.name }))) return;
    guard(async () => {
      await splunk.deleteAlert(a.name);
      await refresh();
    });
  }

  // Reopens the search on the window that triggered the alert.
  function inspect(a, time) {
    const length = windowSeconds[a['dispatch.earliest_time']] ?? 900;
    onsearch({ query: a.search.replace(/^search\s+/, ''), earliest: String(time - length), latest: String(time) });
  }
</script>

<div class="toolbar"><h2>{tr('Alerts')}</h2><span class="spacer"></span><button onclick={refresh}>{tr('Refresh')}</button></div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if !loaded}
  <progress aria-label={tr('Loading')}></progress>
{:else}
  <p class="muted">
    {tr('Triggers are recorded here.')}
    {#if permission === 'granted'}{tr('A notification appears as long as this site is open in a tab.')}
    {:else if permission === 'default'}<button onclick={allow}>{tr('Turn on notifications')}</button>
    {:else if permission === 'denied'}{tr('Notifications are blocked for this site in the browser.')}
    {:else}{tr('This browser does not support notifications.')}{/if}
  </p>
  {#each alerts as a (a.name)}
    <section class="card">
      <div class="panel-head">
        <h2>{a.name}</h2>
        <span class="muted">{disabled(a) ? tr('Paused') : tr('Active')}</span>
        <span class="spacer"></span>
        <button onclick={() => toggle(a)}>{disabled(a) ? tr('Resume') : tr('Pause')}</button>
        <button onclick={() => remove(a)}>{tr('Delete')}</button>
      </div>
      <p><code>{a.search}</code></p>
      <p class="muted">{tr('More than {n} results', { n: fmt(Number(a.alert_threshold)) })} · {label(WINDOWS, a['dispatch.earliest_time']).toLowerCase()} · {label(FREQUENCIES, a.cron_schedule).toLowerCase()}
        {#if on(a['alert.suppress'])} · {tr('silent for {time} after a trigger', { time: label(SILENCES, a['alert.suppress.period']).toLowerCase() })}{/if}
        {#if on(a['action.email'])} · {tr('email to {address}', { address: a['action.email.to'] })}{/if}</p>
      {#if a.fired.length}
        <details>
          <summary>{trn(a.fired.length, 'Triggered once, on {time}', 'Triggered {n} times, last on {time}', { n: fmt(a.fired.length), time: fmtTime(a.fired[0] * 1000) })}</summary>
          <ul>
            {#each a.fired.slice(0, 20) as time}<li><button class="link" onclick={() => inspect(a, time)}>{fmtTime(time * 1000)}</button></li>{/each}
          </ul>
        </details>
      {:else}
        <p class="muted">{tr('Never triggered.')}</p>
      {/if}
    </section>
  {:else}
    <p class="muted">{tr('No alerts. Run a search, then “Create an alert”.')}</p>
  {/each}
{/if}
