<script>
  import { tr, trn } from '../i18n.js';
  import { fmt, fmtTime } from '../format.js';
  import { buckets, rollIndex } from './api.js';
  import { bucketsByState, fmtSize, reveal } from './values.js';

  /** `onchange`: rereads the list of indexes. */
  let { index, can, guard, onclose, onchange } = $props();

  const LIMIT = 200;
  const STATES = { hot: () => tr('Hot: being written'), warm: () => tr('Warm: closed, recent'), cold: () => tr('Cold: older'), thawed: () => tr('Thawed: back from the archive') };

  let all = $state.raw(null);
  let busy = $state(false);

  const hot = $derived(all?.states.find((s) => s.state === 'hot'));
  const servers = $derived(new Set(all?.list.map((b) => b.server)).size > 1);
  const folders = $derived([
    [tr('Hot and warm'), index.homePath_expanded ?? index.homePath],
    [tr('Cold'), index.coldPath_expanded ?? index.coldPath],
    [tr('Archive'), index.coldToFrozenDir || (index.coldToFrozenScript ? tr('By a script on the server') : tr('None: the oldest events are deleted'))],
  ]);
  const time = (seconds) => (Number.isFinite(seconds) ? fmtTime(seconds * 1000) : '–');

  const load = async () => (all = bucketsByState(await buckets(index)));
  guard(load);

  async function roll() {
    busy = true;
    await guard(async () => {
      await rollIndex(index);
      await Promise.all([load(), onchange()]);
    });
    busy = false;
  }
</script>

<section class="card admin-buckets" {@attach reveal} aria-label={tr('Buckets of {name}', { name: index.name })}>
  <div class="toolbar">
    <h3>{tr('Buckets of {name}', { name: index.name })}</h3><span class="spacer"></span>
    {#if can.indexes && hot}<button onclick={roll} disabled={busy} title={tr('Closes the buckets being written: they become warm, and new ones open with the next events.')}>{busy ? tr('Closing…') : tr('Close hot buckets')}</button>{/if}
    <button onclick={() => guard(load)}>{tr('Refresh')}</button>
    <button onclick={onclose}>{tr('Close')}</button>
  </div>
  <dl class="admin-facts">
    {#each folders as [label, path] (label)}<div><dt>{label}</dt><dd>{path}</dd></div>{/each}
  </dl>
  {#if !all}<progress aria-label={tr('Loading')}></progress>
  {:else if !all.list.length}<p class="muted">{tr('This index is empty.')}</p>
  {:else}
    <div class="scroll admin-list">
      <table>
        <thead><tr><th>{tr('State')}</th><th class="num">{tr('Buckets')}</th><th class="num">{tr('Events')}</th><th class="num">{tr('Size')}</th><th>{tr('Oldest event')}</th><th>{tr('Latest event')}</th></tr></thead>
        <tbody>
          {#each all.states as s (s.state)}
            <tr><th scope="row">{STATES[s.state]()}</th><td class="num">{fmt(s.count)}</td><td class="num">{fmt(s.events)}</td><td class="num">{fmtSize(s.mb)}</td><td>{time(s.start)}</td><td>{time(s.end)}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <details>
      <summary>{trn(all.list.length, '{n} bucket in detail', '{n} buckets in detail')}</summary>
      <div class="scroll admin-list">
        <table>
          <thead><tr><th>{tr('State')}</th><th class="num">{tr('Events')}</th><th class="num">{tr('Size')}</th><th>{tr('Oldest event')}</th><th>{tr('Latest event')}</th>{#if servers}<th>{tr('Server')}</th>{/if}<th>{tr('Folder')}</th></tr></thead>
          <tbody>
            {#each all.list.slice(0, LIMIT) as b (b.key)}
              <tr><th scope="row">{b.state}</th><td class="num">{fmt(b.events)}</td><td class="num">{fmtSize(b.mb)}</td><td>{time(b.start)}</td><td>{time(b.end)}</td>{#if servers}<td>{b.server}</td>{/if}<td class="admin-path">{b.path}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if all.list.length > LIMIT}<p class="muted">{tr('Only the first {n} are listed.', { n: fmt(LIMIT) })}</p>{/if}
    </details>
  {/if}
</section>
