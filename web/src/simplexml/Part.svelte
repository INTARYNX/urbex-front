<script>
  // In editing: surrounds an element with a label that chooses it, and moves it if it is a panel.
  import { tr } from '../i18n.js';

  let { node, name, edit, live = false, children } = $props();
  let side = $state('');

  const isPanel = $derived(node?.tagName === 'panel');
  const pick = (event) => { event.stopPropagation(); edit.select(node); };
  function over(event) {
    if (!edit.dragged || edit.dragged === node) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    side = event.clientX < box.left + box.width / 2 ? 'before' : 'after';
  }
  function drop(event) {
    if (!side) return;
    event.preventDefault();
    edit.drop(node, side);
    side = '';
  }
</script>

<!-- The label carries the keyboard action; the click on the area is only a shortcut for it. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class={['ed-part', { on: edit.selected === node, panel: isPanel }, side && `drop-${side}`]} onclick={pick}
  ondragover={isPanel ? over : undefined} ondragleave={() => (side = '')} ondrop={isPanel ? drop : undefined}>
  <button type="button" class="ed-chip" aria-pressed={edit.selected === node} onclick={pick} draggable={isPanel}
    title={isPanel ? tr('Drag to move') : undefined}
    ondragstart={(e) => { e.dataTransfer.setData('text/plain', 'panel'); e.dataTransfer.effectAllowed = 'move'; edit.drag(node); }} ondragend={() => edit.drag(null)}>{isPanel ? '⠿ ' : ''}{name}</button>
  <div inert={!live && !isPanel}>{@render children()}</div>
</div>
