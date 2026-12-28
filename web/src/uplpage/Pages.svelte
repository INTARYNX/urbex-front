<script>
  import { tr } from '../i18n.js';
  import { substitute } from '../simplexml/tokens.js';
  import Block from './Block.svelte';
  import { parse } from './page.js';

  // `hash` : « p=nom&paramètre=valeur ».
  let { hash, onexpired, onsearch } = $props();

  const files = import.meta.glob('./pages/*.upl', { query: '?raw', import: 'default', eager: true });
  const pages = Object.fromEntries(Object.entries(files).map(([path, source]) => {
    const name = path.match(/([^/]+)\.upl$/)[1];
    try { return [name, { source, ...parse(source) }]; } catch (e) { return [name, { source, error: e.message }]; }
  }));

  let params = $derived(new URLSearchParams(hash));
  let name = $derived(params.get('p'));
  let page = $derived(Object.hasOwn(pages, name) ? pages[name] : null);
  const get = $derived((n) => params.get(n) || undefined);
  let missing = $derived(page?.names?.filter((n) => !get(n)) ?? []);
</script>

{#if name}<a href="#p=">‹ {tr('Pages')}</a>{/if}
{#if !name}
  <h2 class="up-title">{tr('Pages written as searches')} <small class="muted">{tr('trial')}</small></h2>
  <p class="muted">{tr('One text file per page: each search feeds a table or a chart, and a click opens another page.')}</p>
  <ul>
    {#each Object.entries(pages) as [file, { names }]}
      <li>{#if names?.length}{file} <span class="muted">{tr('needs: {names}', { names: names.join(', ') })}</span>{:else}<a href="#p={file}">{file}</a>{/if}</li>
    {/each}
  </ul>
{:else if !page}
  <p class="error" role="alert">{tr('No page named “{name}”.', { name })}</p>
{:else}
  {#key hash}
    <!-- Le titre reçoit le focus : après un lien, le clavier repart du haut de la page. -->
    <h2 class="up-title" tabindex="-1" {@attach (node) => node.focus()}>{page.title ? substitute(page.title, get).text : name}</h2>
    {#if page.error}
      <p class="error" role="alert">{page.error}</p>
    {:else if missing.length}
      <p class="error" role="alert">{tr('Nothing was run: the address lacks {names}.', { names: missing.join(', ') })}</p>
    {:else}
      {#each page.blocks as block}<Block {block} range={page.range} {get} {onexpired} {onsearch} />{/each}
    {/if}
    <details><summary class="muted">{tr('Page source')}</summary><pre class="card up-source">{page.source}</pre></details>
  {/key}
{/if}
