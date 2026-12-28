<script>
  // Liste de propositions sous une zone de saisie, qui lui passe ses touches.
  import { tr } from './i18n.js';

  let { found = $bindable(), onaccept, style } = $props();

  let active = $derived((found, 0));
  // Entrée ne prend une proposition que si on a parcouru cette liste.
  let browsed = null;

  /** Vrai si cette liste a été parcourue au clavier. */
  export const moved = () => !!found && browsed === found;

  /** Rend vrai si la touche a servi à la liste. */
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
        <!-- mousedown : agir avant que la zone de saisie perde le curseur. -->
        <button type="button" tabindex="-1" onmousedown={(e) => { e.preventDefault(); onaccept(item); }}>{item.label}</button>
      </li>
    {/each}
  </ul>
{/if}
