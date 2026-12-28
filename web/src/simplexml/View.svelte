<script>
  import { tr } from '../i18n.js';
  // Affiche un tableau Simple XML déjà lu.
  import { onMount, untrack } from 'svelte';
  import * as splunk from '../splunk.js';
  import { Board, createSearch } from './board.svelte.js';
  import Input from './Input.svelte';
  import Panel from './Panel.svelte';
  import Part from './Part.svelte';
  import { inlineStyles, loadStyles, scoped } from './style.js';

  let { model, app, name, user, params, onparams, onnavigate, onsearch, onexpired, edit, finished } = $props();

  const board = untrack(() => new Board({ model, app, name, user, params, onexpired, finished, navigate: go }));
  untrack(() => model.searches.forEach((s) => createSearch(board, s, { rows: 0 })));

  function go(to) {
    if (to.name === 'search' && !to.blank) return onsearch({ query: to.params.get('q') ?? '', earliest: to.params.get('earliest') || '0', latest: to.params.get('latest') || 'now' });
    onnavigate(to);
  }

  // Les saisies ont écrit leurs valeurs initiales pendant leur création.
  onMount(() => {
    // Une saisie qui relance d'elle-même et a déjà une valeur vaut un envoi.
    const eager = model.inputs.some((i) => i.submits && (i.type === 'time' || board.get(i.token) !== undefined));
    if (!model.submitButton || model.autoRun || eager) board.submit();
  });

  // Les autres jetons reçus par l'adresse y restent : un retour ou un rechargement les retrouve.
  const given = untrack(() => [...params].filter(([k]) => !k.startsWith('form.')));
  $effect(() => {
    const out = new URLSearchParams(given);
    for (const [k, v] of Object.entries(board.draft)) if (k.startsWith('form.')) out.append(k, v);
    untrack(() => onparams(out));
  });

  $effect(() => {
    if (!model.refresh) return;
    const timer = setInterval(() => !document.hidden && board.tick++, model.refresh * 1000);
    return () => clearInterval(timer);
  });

  let missing = $state.raw([]);
  /** Pose une feuille sur la page le temps du tableau. */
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
  // Les <style> du tableau passent après les fichiers.
  $effect(() => adopt([files, inline].filter(Boolean).join('\n')));

  export const refresh = () => board.tick++;
</script>

<div class="sx-frame"><div class="dashboard-body"><div class="dashboard">
{#if model.description}<p class="muted sx-description description">{board.text(model.description)}</p>{/if}
{#if model.scripts.length}<p class="muted">{tr('This dashboard has its own JavaScript ({files}), which is not run: some parts may be missing.', { files: model.scripts.join(', ') })}</p>{/if}
{#if missing.length}<p class="muted">{tr('Stylesheets not found in the app: {files}.', { files: missing.join(', ') })}</p>{/if}
{#if board.risky.length && !board.allowed}
  <p class="error" role="alert">{tr('Searches in this dashboard write data or take action ({commands}).', { commands: board.risky.join(', ') })} <button onclick={() => (board.allowed = true)}>{tr('Run them')}</button></p>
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
