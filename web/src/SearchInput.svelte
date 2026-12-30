<script>
  import { tr } from './i18n.js';
  import { tick } from 'svelte';
  import * as splunk from './splunk.js';
  import { complete } from './complete.js';
  import Suggestions from './Suggestions.svelte';

  let { value = $bindable(), summary, onsubmit } = $props();

  let area;
  let found = $state.raw(null);
  let list = $state();
  let known = {};

  // Without these lists the input remains usable: the failure is ignored.
  splunk.metadata().then((m) => (known = m)).catch(() => {});

  function suggest() {
    found = complete(area.value, area.selectionStart, known, summary);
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
    if (list.press(event)) return;
    if (event.key === 'Enter' && !event.shiftKey) {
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
  <Suggestions bind:this={list} bind:found onaccept={accept} />
</div>
