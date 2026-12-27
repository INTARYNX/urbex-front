<script>
  // Actions d'un <drilldown>, <change>, <init>, <done>… : chaque ligne modifie sa propre balise.
  import { tr } from '../i18n.js';
  import { insert, make, remove, rename, setAttribute, setBody, subs } from './edit.js';
  import Field from './Field.svelte';

  let { node, change, tokens = [], names = [], links = true, conditions = 'match' } = $props();

  const ACTIONS = { set: tr('Set a token'), unset: tr('Clear a token'), eval: tr('Calculate a token'), ...(links ? { link: tr('Open a link') } : {}) };
  const TESTS = { match: tr('If the expression is true'), value: tr('If the value is'), label: tr('If the label is'), field: tr('If the clicked field is') };
  let groups = $derived(subs(node, 'condition').length ? subs(node, 'condition') : [node]);
  const testOf = (n) => Object.keys(TESTS).find((t) => n.hasAttribute(t)) ?? conditions;

  const add = (parent, tag) => change(() => insert(parent, make(parent, tag, tag === 'link' ? { target: '_blank' } : { token: '' })));
  function addCondition() {
    change(() => {
      // Les actions déjà posées deviennent la première condition : Splunk ignore celles qui restent à côté.
      const loose = subs(node, ...Object.keys(ACTIONS), 'link');
      const make1 = () => insert(node, make(node, 'condition', { [conditions]: conditions === 'match' ? 'true()' : '*' }));
      const first = subs(node, 'condition').length ? null : make1();
      if (first) for (const a of loose) { remove(a); insert(first, a); }
      if (!first || loose.length) make1();
    });
  }
  function setTest(group, kind, text) {
    change(() => {
      for (const t of Object.keys(TESTS)) group.removeAttribute(t);
      group.setAttribute(kind, text);
    });
  }
</script>

{#each groups as group, i}
  <div class={group === node ? '' : 'ed-group'}>
    {#if group !== node}
      <div class="ed-line">
        <Field label={i ? tr('Otherwise, condition') : tr('Condition')} empty="" kind={TESTS} value={testOf(group)} onset={(v) => setTest(group, v, group.getAttribute(testOf(group)) ?? '')} />
        <button type="button" class="ed-x" aria-label={tr('Remove the condition')} onclick={() => change(() => remove(group))}>×</button>
      </div>
      <Field label={tr('Test')} value={group.getAttribute(testOf(group)) ?? ''} {tokens} onset={(v) => setTest(group, testOf(group), v)} />
    {/if}
    {#each subs(group, 'set', 'unset', 'eval', 'link') as action}
      <div class="ed-group">
        <div class="ed-line">
          <Field label={tr('Action')} empty="" kind={ACTIONS} value={action.tagName} onset={(v) => change(() => {
            const next = rename(action, v);
            if (v === 'link') next.removeAttribute('token'); else { next.removeAttribute('target'); if (!next.hasAttribute('token')) next.setAttribute('token', ''); }
          })} />
          <button type="button" class="ed-x" aria-label={tr('Remove the action')} onclick={() => change(() => remove(action))}>×</button>
        </div>
        {#if action.tagName === 'link'}
          <Field label={tr('Address')} kind="area" value={action.textContent.trim()} {tokens} hint="/app/search/dashboard?form.host=$click.value$" onset={(v) => change(() => setBody(action, v))} />
          <Field label={tr('Open in')} empty="" kind={{ _blank: tr('A new tab'), '': tr('The same tab') }} value={action.getAttribute('target') ?? ''} onset={(v) => change(() => setAttribute(action, 'target', v))} />
        {:else}
          <Field label={tr('Token')} value={action.getAttribute('token') ?? ''} hint={names[0] ?? 'form.host'} onset={(v) => change(() => action.setAttribute('token', v.trim().replace(/^\$|\$$/g, '')))} />
          {#if action.tagName !== 'unset'}<Field label={action.tagName === 'eval' ? tr('Expression') : tr('Value')} value={action.textContent} {tokens} onset={(v) => change(() => setBody(action, v))} />{/if}
        {/if}
      </div>
    {/each}
    <div class="ed-buttons">
      {#each Object.entries(ACTIONS) as [tag, name]}<button type="button" onclick={() => add(group, tag)}>+ {name}</button>{/each}
    </div>
  </div>
{/each}
<div class="ed-buttons"><button type="button" onclick={addCondition}>+ {tr('Condition')}</button></div>
