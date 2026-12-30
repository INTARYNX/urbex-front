<script>
  // List of suggestions under an input box, which passes its keys to it.
  import { tr } from './i18n.js';

  let { found = $bindable(), onaccept, style } = $props();

  let active = $derived((found, 0));
  // Enter only takes a suggestion if this list has been browsed.
  let browsed = null;

  /** True if this list has been browsed with the keyboard. */
  export const moved = () => !!found && browsed === found;

  /** Returns true if the key was used by the list. */
  export function press(event) {
    if (!found) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + found.items.length) % found.items.length;
      browsed = found;
    } else if ((event.key === 'Tab' && !event.shiftKey) || (event.key === 'Enter' && browsed === found)) onaccept(found.items[active]);
    else if (event.key === 'Escape') found = null;
    else return false;
    event.preventDefault();
    return true;
  }
</script>

{#if found}
  <ul class="suggestions" role="listbox" aria-label={tr('Suggestions')} {style}>
    {#each found.items as item, i}
      <li role="option" aria-selected={i === active}>
        <!-- mousedown: act before the input box loses the cursor. -->
        <button type="button" tabindex="-1" onmousedown={(e) => { e.preventDefault(); onaccept(item); }}>{item.label}</button>
      </li>
    {/each}
  </ul>
{/if}
