<script>
  import { confirmed } from '../dialog.js';
  import { tr } from '../i18n.js';
  // Displays an already read Simple XML dashboard.
  import { onMount, tick, untrack } from 'svelte';
  import * as splunk from '../splunk.js';
  import { Board, createSearch } from './board.svelte.js';
  import Input from './Input.svelte';
  import Panel from './Panel.svelte';
  import Part from './Part.svelte';
  import { allowApp, allowedApps, canAllow, findScripts } from './scripts/access.js';
  import { inlineStyles, loadStyles, scoped } from './style.js';

  let { model, app, name, user, params, onparams, onnavigate, onsearch, onexpired, edit, finished, every = null } = $props();

  const board = untrack(() => new Board({ model, app, name, user, params, onexpired, finished, navigate: go }));
  untrack(() => model.searches.forEach((s) => createSearch(board, s, { rows: 0 })));

  function go(to) {
    if (to.name === 'search' && !to.blank) return onsearch({ query: to.params.get('q') ?? '', earliest: to.params.get('earliest') || '0', latest: to.params.get('latest') || 'now' });
    onnavigate(to);
  }

  // The inputs wrote their initial values during their creation.
  onMount(() => {
    // An input that relaunches by itself and already has a value is worth a submit.
    const eager = model.inputs.some((i) => i.submits && (i.type === 'time' || board.get(i.token) !== undefined));
    if (!model.submitButton || model.autoRun || eager) board.submit();
  });

  // The other tokens received by the address stay there: a return or a reload finds them again.
  const given = untrack(() => [...params].filter(([k]) => !k.startsWith('form.')));
  $effect(() => {
    const out = new URLSearchParams(given);
    for (const [k, v] of Object.entries(board.draft)) if (k.startsWith('form.')) out.append(k, v);
    untrack(() => onparams(out));
  });

  $effect.pre(() => {
    board.still = !!edit;
    board.every = every;
  });

  $effect(() => {
    if (!model.refresh || edit || every !== null) return;
    const timer = setInterval(() => !document.hidden && board.tick++, model.refresh * 1000);
    return () => clearInterval(timer);
  });

  // Scripts of the dashboard. They wait for the page to be drawn, and do not run during an edit.
  /** `null`: nothing to say; otherwise the files held back and the applications to authorize. */
  let held = $state.raw(null);
  let problems = $state.raw([]);
  let closed = false;
  async function runScripts() {
    const found = await findScripts(app, model.scripts);
    if (!found.files.length || closed) return;
    const allowed = await allowedApps().catch(() => []);
    const wanted = found.apps.filter((a) => !allowed.includes(a));
    if (wanted.length) {
      held = { files: found.files.map((f) => f.name), wanted, can: await canAllow().catch(() => false) };
      return;
    }
    held = null;
    const { start } = await import('./scripts/runtime.js');
    await tick();
    await Promise.allSettled(board.loading);
    await tick();
    if (closed) return;
    const runtime = await start({ board, model, files: found.files, allowed, report: (text) => { if (!problems.includes(text)) problems = [...problems, text]; } });
    if (closed) return runtime.stop();
    board.scripts = runtime;
    await runtime.run();
  }
  onMount(() => {
    if (edit) return;
    runScripts().catch((e) => (problems = [...problems, e.message]));
    return () => {
      closed = true;
      board.scripts?.stop();
      board.scripts = null;
    };
  });
  $effect(() => {
    // Read each token: the script learns of every change.
    JSON.stringify([board.draft, board.sent]);
    untrack(() => board.scripts?.pull());
  });
  async function allow() {
    if (!await confirmed(tr('The scripts of “{app}” will run for everyone, with the rights of whoever opens the dashboard: they can read and change all that this person can. Allow them?', { app: held.wanted.join(', ') }))) return;
    try {
      for (const a of held.wanted) await allowApp(a);
      await runScripts();
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else problems = [...problems, e.message];
    }
  }

  let missing = $state.raw([]);
  /** Puts a stylesheet on the page for the time of the dashboard. */
  function adopt(css) {
    if (!css) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => (document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet));
  }
  let files = $state('');
  $effect(() => {
    let open = true;
    loadStyles(app, model.stylesheets).then((r) => open && ([files, missing] = [r.css, r.missing]));
    return () => (open = false);
  });
  const own = untrack(() => inlineStyles(model.rows.flatMap((r) => r.panels)));
  let inline = $derived([...own, ...board.styles].map((s) => scoped(board.text(s))).join('\n'));
  // The <style> of the dashboard come after the files.
  $effect(() => adopt([files, inline, ...board.sheets].filter(Boolean).join('\n')));

  export const refresh = () => board.tick++;
</script>

<div class="sx-frame"><div class="dashboard-body"><div class="dashboard">
{#if model.description}<p class="muted sx-description description">{board.text(model.description)}</p>{/if}
{#if held}
  <p class="muted">{tr('This dashboard has its own JavaScript ({files}), which is not run: some parts may be missing.', { files: held.files.join(', ') })}
    {#if held.can}<button onclick={allow}>{tr('Allow the scripts of {app}', { app: held.wanted.join(', ') })}</button>{:else}{tr('An administrator can allow it.')}{/if}</p>
{:else if edit && model.scripts.length}<p class="muted">{tr('The scripts of the dashboard do not run while you edit it.')}</p>{/if}
{#each problems as p (p)}<p class="error" role="alert">{tr('Dashboard script: {error}', { error: p })}</p>{/each}
{#if missing.length}<p class="muted">{tr('Stylesheets not found in the app: {files}.', { files: missing.join(', ') })}</p>{/if}
{#if board.risky.length && !board.allowed}
  <p class="error" role="alert">{tr('Searches in this dashboard write data or take action ({commands}).', { commands: board.risky.join(', ') })} <button onclick={() => board.allow()}>{tr('Run them')}</button></p>
{/if}
{#if board.notice}<p class="error" role="alert">{board.notice} <button onclick={() => (board.notice = '')}>{tr('Close')}</button></p>{/if}

{#if model.inputs.length && (!model.hideFilters || edit)}
  <form class="sx-inputs fieldset" onsubmit={(e) => { e.preventDefault(); board.submit(); }}>
    {#each model.inputs as input}{#if edit}<Part node={input.node} name={input.label || input.token || tr('Input')} {edit} live><Input {input} /></Part>{:else}<Input {input} />{/if}{/each}
    {#if model.submitButton}<button class="primary">{tr('Submit')}</button>{/if}
  </form>
{/if}

{#each model.rows as row}
  {@const width = `${100 / Math.max(1, row.panels.filter((p) => board.filled(p)).length)}%`}
  <div class="sx-row dashboard-row" id={row.id} hidden={!edit && !board.shown(row)}>
    {#each row.panels as panel}<Panel {panel} {width} {onsearch} {edit} load={() => splunk.getPanel(app, panel.ref)} />{/each}
  </div>
{/each}
</div></div></div>
