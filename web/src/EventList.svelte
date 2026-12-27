<script>
  import { tr } from './i18n.js';
  import { fmtTime } from './format.js';

  // `onselect(événement, champ, valeur)` : clic sur une valeur, ou sur un mot du texte brut (`_raw`).
  let { events, onselect } = $props();

  // Mot sous le pointeur, coupé là où l'index coupe le texte.
  function pick(event, ev) {
    if (!onselect) return;
    const at = document.caretPositionFromPoint?.(event.clientX, event.clientY) ?? document.caretRangeFromPoint?.(event.clientX, event.clientY);
    const [node, offset] = [at?.offsetNode ?? at?.startContainer, at?.offset ?? at?.startOffset];
    if (node?.nodeType !== Node.TEXT_NODE || !event.currentTarget.contains(node)) return;
    const split = /[\s[\]<>(){}|!;,'"*&?+=:/.@$#%\\-]/;
    let [from, to] = [offset, offset];
    while (from > 0 && !split.test(node.data[from - 1])) from--;
    while (to < node.data.length && !split.test(node.data[to])) to++;
    if (to === from) return;
    event.preventDefault();
    onselect(ev, '_raw', node.data.slice(from, to));
  }
</script>

{#each events as ev}
  <details>
    <summary>
      <time>{fmtTime(ev._time)}</time>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <code class:clickable={onselect} onclick={(e) => pick(e, ev)}>{ev._raw}</code>
    </summary>
    <dl>
      {#each Object.entries(ev).filter(([k]) => !k.startsWith('_')) as [k, v]}
        <dt>{k}</dt><dd>{#snippet value()}{Array.isArray(v) ? v.join(', ') : v}{/snippet}{#if onselect}<button class="link" onclick={() => onselect(ev, k, v)}>{@render value()}</button>{:else}{@render value()}{/if}</dd>
      {/each}
    </dl>
  </details>
{:else}
  <p class="muted">{tr('No events. Widen the time range or check the index.')}</p>
{/each}
