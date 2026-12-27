<script>
  import { tr } from './i18n.js';
  import * as splunk from './splunk.js';
  import { FREQUENCIES, WINDOWS } from './frequencies.js';

  let { search } = $props();

  let open = $state(false);
  let name = $state('');
  let threshold = $state(0);
  let earliest = $state('-15m');
  let cron = $state('*/5 * * * *');
  let busy = $state(false);
  let error = $state('');
  let done = $state(false);

  async function submit(event) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      await splunk.createAlert({ name: name.trim(), search: search.query, earliest, cron, threshold });
      open = false;
      done = true;
    } catch (e) {
      error = e.message;
    }
    busy = false;
  }
</script>

{#if !open}
  <button onclick={() => { open = true; done = false; }}>{tr('Create an alert')}</button>
  {#if done}<span role="status">{tr('Alert created')}</span>{/if}
{:else}
  <form class="card inline-form" onsubmit={submit}>
    <label class="grow">{tr('Alert name')} <input bind:value={name} required /></label>
    <label>{tr('If more than')} <input type="number" min="0" bind:value={threshold} required /></label>
    <span class="hint">{search.kind === 'events' ? tr('events') : tr('result rows')}</span>
    <label>{tr('Over')} <select bind:value={earliest}>{#each WINDOWS as [v, l]}<option value={v}>{l}</option>{/each}</select></label>
    <label>{tr('Check')} <select bind:value={cron}>{#each FREQUENCIES as [v, l]}<option value={v}>{l}</option>{/each}</select></label>
    <button class="primary" disabled={busy}>{tr('Create')}</button>
    <button type="button" onclick={() => (open = false)}>{tr('Close')}</button>
  </form>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
