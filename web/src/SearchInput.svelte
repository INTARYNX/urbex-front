<script>
  import { tr } from './i18n.js';
  import { tick } from 'svelte';
  import * as splunk from './splunk.js';
  import { complete } from './complete.js';

  let { value = $bindable(), summary, onsubmit } = $props();

  let area;
  let found = $state.raw(null);
  let active = $state(0);
  let navigated = false;
  let known = {};

  // Sans ces listes la saisie reste utilisable : l'échec est ignoré.
  splunk.metadata().then((m) => (known = m)).catch(() => {});

  function suggest() {
    found = complete(area.value, area.selectionStart, known, summary);
    active = 0;
    navigated = false;
  }

  async function accept(item) {
    const end = area.selectionStart;
    const position = found.start + item.insert.length;
    value = value.slice(0, found.start) + item.insert + value.slice(end);
    found = null;
    await tick();
    area.focus();
    area.setSelectionRange(position, position);
    if (item.insert.endsWith('=')) suggest();
  }

  function onkeydown(event) {
    if (found && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + found.items.length) % found.items.length;
      navigated = true;
    } else if (found && (event.key === 'Tab' && !event.shiftKey || event.key === 'Enter' && navigated)) {
      event.preventDefault();
      accept(found.items[active]);
    } else if (event.key === 'Escape') {
      found = null;
    } else if (event.key === 'Enter' && !event.shiftKey) {
      found = null;
      onsubmit(event);
    }
  }
</script>

<div class="search-input">
  <textarea
    bind:this={area} bind:value {onkeydown} oninput={suggest} onblur={() => (found = null)}
    rows="1" spellcheck="false" autocomplete="off" aria-label={tr('Search')}
  ></textarea>
  {#if found}
    <ul class="suggestions" role="listbox" aria-label={tr('Suggestions')}>
      {#each found.items as item, i}
        <li role="option" aria-selected={i === active}>
          <!-- mousedown : agir avant que la zone de saisie perde le curseur. -->
          <button type="button" tabindex="-1" onmousedown={(e) => { e.preventDefault(); accept(item); }}>{item.label}</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
