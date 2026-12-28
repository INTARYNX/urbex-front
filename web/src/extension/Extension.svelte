<script>
  // Montre une extension. `id` : « application.nom » ; `tokens` : jetons qu'elle peut changer, avec leur valeur.
  import { locale, tr } from '../i18n.js';
  import { timeZone } from '../zone.js';
  import bridge from './bridge.js?raw';
  import { COLORS, extensionOf, page, readExtension, readMessage } from './frame.js';

  let { id, title = '', data, options = {}, tokens = {}, height, onpick, onset, missing } = $props();

  const file = $derived(extensionOf(id));
  const source = $derived(file && readExtension(file));
  let frame = $state();
  let ready = $state(false);
  let natural = $state(120);
  let problem = $state('');
  let loads = 0;

  const dark = matchMedia('(prefers-color-scheme: dark)');
  let isDark = $state(dark.matches);
  $effect(() => {
    const change = () => (isDark = dark.matches);
    dark.addEventListener('change', change);
    return () => dark.removeEventListener('change', change);
  });
  function colors() {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(COLORS.map((c) => [c, style.getPropertyValue(`--${c}`).trim()]));
  }

  const build = (text) => page(text, { url: file.url, origin: location.origin, bridge, colors: colors(), lang: locale.slice(0, 2) });

  $effect(() => {
    if (!ready || !frame) return;
    const state = $state.snapshot({ options, tokens });
    frame.contentWindow.postMessage({ state: { ...state, fields: data.fields, rows: data.rows, theme: { dark: isDark, colors: colors() }, locale, timeZone } }, '*');
  });

  function onmessage(event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== 'null') return;
    const m = readMessage(event.data, { fields: data.fields, tokens: Object.keys(tokens) });
    if (!m) return;
    if (m.kind === 'ready') ready = true;
    else if (m.kind === 'height') natural = m.value;
    else if (m.kind === 'silent') problem = tr('The extension never calls urbex.render().');
    else if (m.kind === 'error') problem = m.text;
    else if (m.kind === 'blocked') problem = tr('blocked: {name}. An extension only loads the files of its app.', { name: m.text });
    else if (m.kind === 'refused') problem = tr('it may not change the token “{name}”.', { name: m.text });
    // Une extension ne clique pas toute seule : la personne vient d'agir, et dans ce cadre.
    else if (m.kind === 'click') { if (navigator.userActivation?.isActive !== false && document.activeElement === frame) onpick?.(m.row, m.field); }
    else if (m.value !== tokens[m.name]) onset?.(m.name, m.value);
  }
  // Une extension qui quitte sa page ne reçoit plus rien.
  function onload() {
    if (++loads < 2) return;
    ready = false;
    frame = undefined;
    problem = tr('it tried to open another page and was stopped.');
    left = true;
  }
  let left = $state(false);
</script>

<svelte:window {onmessage} />

{#await source}<progress aria-label={tr('Loading')}></progress>
{:then text}
  {#if typeof text !== 'string'}{@render missing?.()}
  {:else}
    {#if problem}<p class="error" role="alert">{tr('Extension “{name}”: {error}', { name: id, error: problem })}</p>{/if}
    {#if !left}<iframe class="extension" bind:this={frame} {onload} title={title || id} sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc={build(text)} style:height="{height || natural}px"></iframe>{/if}
  {/if}
{/await}
