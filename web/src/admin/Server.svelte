<script>
  import { tr } from '../i18n.js';
  import { fmt, fmtPercent, fmtTime } from '../format.js';
  import { allowedApps, revokeApp } from '../simplexml/scripts/access.js';
  import { indexes, server } from './api.js';
  import { fmtSize } from './values.js';

  let { guard } = $props();
  let data = $state.raw(null);
  let scripted = $state.raw([]);
  const readScripts = async () => (scripted = await allowedApps());
  guard(readScripts);
  const revoke = (app) => guard(async () => {
    await revokeApp(app);
    await readScripts();
  });

  const load = () => guard(async () => {
    const [state, all] = await Promise.all([server(), indexes()]);
    data = { ...state, events: all.reduce((n, i) => n + (Number(i.totalEventCount) || 0), 0), size: all.reduce((n, i) => n + (Number(i.currentDBSizeMB) || 0), 0) };
  });
  load();
  $effect(() => {
    const timer = setInterval(() => !document.hidden && load(), 30000);
    return () => clearInterval(timer);
  });
</script>

{#if !data}<progress aria-label={tr('Loading')}></progress>
{:else}
  {@const i = data.info}
  <section class="card">
    <div class="panel-head"><h2>{i.serverName}</h2></div>
    <dl class="admin-facts">
      <div><dt>{tr('Version')}</dt><dd>{i.product_type === 'urbex' ? 'urbex' : 'Splunk'} {i.version}</dd></div>
      <div><dt>{tr('System')}</dt><dd>{i.os_name} {i.cpu_arch}</dd></div>
      <div><dt>{tr('Processors')}</dt><dd>{fmt(i.numberOfVirtualCores ?? i.numberOfCores)}</dd></div>
      {#if i.startup_time}<div><dt>{tr('Started')}</dt><dd>{fmtTime(i.startup_time * 1000)}</dd></div>{/if}
      <div><dt>{tr('Events')}</dt><dd>{fmt(data.events)}</dd></div>
      <div><dt>{tr('Size of the indexes')}</dt><dd>{fmtSize(data.size)}</dd></div>
    </dl>
  </section>
  {#if data.disks.length}
    <section class="card">
      <div class="panel-head"><h2>{tr('Disks')}</h2></div>
      {#each data.disks as d (d.path)}
        {@const used = d.total ? 1 - d.free / d.total : 0}
        <div class="admin-disk">
          <code>{d.path}</code>
          <meter min="0" max="1" high="0.85" optimum="0" value={used} aria-label={tr('Disk used: {path}', { path: d.path })}>{fmtPercent(used)}</meter>
          <span>{tr('{free} free of {total}', { free: fmtSize(d.free), total: fmtSize(d.total) })}{#if used > 0.85}{' '}· <strong>{tr('Almost full')}</strong>{/if}</span>
        </div>
      {/each}
    </section>
  {/if}
  {#if scripted.length}
    <section class="card">
      <div class="panel-head"><h2>{tr('Dashboard scripts')}</h2></div>
      <p class="muted">{tr('The JavaScript of these apps runs in their dashboards, with the rights of whoever opens them.')}</p>
      <ul class="admin-scripts">
        {#each scripted as app (app)}<li><strong>{app}</strong> <button onclick={() => revoke(app)}>{tr('Forbid')}</button></li>{/each}
      </ul>
    </section>
  {/if}
{/if}
