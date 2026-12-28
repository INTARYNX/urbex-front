<script>
  // Une ligne de résultat par élément : un titre, une description, puis les autres colonnes.
  import { fmtTime } from '../format.js';
  import { tr } from '../i18n.js';
  import Pages from '../simplexml/Pages.svelte';
  import Sparkline from '../simplexml/Sparkline.svelte';
  import { roles } from './page.js';

  let { data, total, href } = $props();

  const SIZE = 20;
  let page = $state(0);
  let { title, description, details } = $derived(roles(data.fields));
  let rows = $derived(data.rows.slice(page * SIZE, (page + 1) * SIZE));

  const spark = (v) => Array.isArray(v) && v[0] === '##__SPARKLINE__##';
  const shown = (row, f) => {
    const value = [row[f] ?? ''].flat().join(', ');
    return f === '_time' && !Number.isNaN(Date.parse(value)) ? fmtTime(value) : value;
  };
</script>

{#if !data.rows.length}
  <p class="muted">{tr('No results.')}</p>
{:else}
  <ul class="up-list">
    {#each rows as row}
      {@const to = href?.of(row)}
      <li class:linked={to}>
        <div class="up-item">
          {#if to}<a href={to} {...href.outside ? { target: '_blank', rel: 'noopener noreferrer' } : {}}>{shown(row, title) || '–'}</a>
          {:else}<strong>{shown(row, title) || '–'}</strong>{/if}
          {#if description && shown(row, description)}<p>{shown(row, description)}</p>{/if}
        </div>
        {#if details.some((f) => shown(row, f))}
          <dl>
            {#each details.filter((f) => shown(row, f)) as f}
              <div><dt>{f}</dt><dd>{#if spark(row[f])}<Sparkline values={row[f].slice(1).map(Number)} />{:else}{shown(row, f)}{/if}</dd></div>
            {/each}
          </dl>
        {/if}
      </li>
    {/each}
  </ul>
  <Pages current={page} size={SIZE} count={data.rows.length} {total} onpage={(n) => (page = n)} />
{/if}
