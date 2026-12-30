import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appContents, bucketsByState, changed, inputDraft, inputSearch, limits, patterns, tighter } from './values.js';

const old = { frozenTimePeriodInSecs: 188697600, maxTotalDataSizeMB: 500000 };

test('seules les limites changées partent', () => {
  // 500,000 MB is displayed rounded: reading it back as it is must change nothing.
  assert.deepEqual(limits({ days: 2184, gb: 488.28 }, old), {});
  assert.deepEqual(limits({ days: 30, gb: null }, old), { frozenTimePeriodInSecs: 2592000 });
  assert.deepEqual(limits({ days: 0.5, gb: 0.0001 }), { frozenTimePeriodInSecs: 43200, maxTotalDataSizeMB: 1 });
  assert.ok(tighter({ maxTotalDataSizeMB: 10 }, old));
  assert.ok(!tighter({ frozenTimePeriodInSecs: 200000000 }, old));
});

test('les buckets se comptent par état', () => {
  const row = (state, startEpoch, endEpoch, eventCount) => ({ id: `web~${startEpoch}`, state, startEpoch, endEpoch, eventCount, sizeOnDiskMB: '0.5', path: `/db/${startEpoch}`, splunk_server: 'a' });
  const { list, states } = bucketsByState([row('cold', '10', '20', '5'), row('warm', '30', '40', '7'), row('hot', '60', '70', '1'), row('warm', '50', '55', '3')]);
  assert.deepEqual(list.map((b) => b.start), [60, 50, 30, 10]);
  assert.deepEqual(states.map((s) => s.state), ['hot', 'warm', 'cold']);
  assert.deepEqual(states[1], { state: 'warm', count: 2, events: 10, mb: 1, start: 30, end: 55 });
  assert.deepEqual(bucketsByState([]), { list: [], states: [] });
});

test('un formulaire n’envoie que ses différences', () => {
  const role = { imported_roles: ['user', 'power'], srchFilter: '', capabilities: ['search'] };
  assert.deepEqual(changed({ imported_roles: ['power', 'user'], srchFilter: '', capabilities: [] }, role), { capabilities: '' });
  assert.deepEqual(changed({ name: 'x', srchFilter: '', capabilities: [] }), { name: 'x' });
  assert.deepEqual(patterns(['web', 'main'], ['old*', '*']), ['*', '_*', 'main', 'old*', 'web']);
});

test('une entrée se lit et se retrouve dans une recherche', () => {
  const old = { index: 'default', host: '$decideOnStartup', sourcetype: 'app' };
  assert.deepEqual(inputDraft({ index: 'index', host: 'host', 'rename-source': 'source', sourcetype: 'sourcetype' }, old), { index: '', host: '', 'rename-source': '', sourcetype: 'app' });
  assert.equal(inputSearch('tcp/raw', { name: 'web1:9514', index: 'default' }), 'index=main source="tcp:9514"');
  assert.equal(inputSearch('udp', { name: '514', index: 'reseau', source: 'syslog' }), 'index=reseau source="syslog"');
  assert.equal(inputSearch('http', { name: 'http://appli', index: 'web' }), 'index=web source="http:appli"');
  assert.equal(inputSearch('script', { name: '$SPLUNK_HOME/etc/apps/a/bin/lire.py -x 1' }), 'index=main source="*etc*apps*a*bin*lire.py"');
  assert.equal(inputSearch('script', { name: 'C:\\Program Files\\s\\a.bat', source: 'mesure', index: 'web' }), 'index=web source="mesure"');
  assert.equal(inputSearch('monitor', { name: '/var/log/' }), 'index=main (source="/var/log/" OR source="/var/log/*")');
  assert.equal(inputSearch('monitor', { name: 'C:\\logs\\*.log' }), 'index=main (source="C:\\\\logs\\\\*.log" OR source="C:\\\\logs\\\\*.log\\\\*")');
});

test('le contenu d’une application tait ce qui manque et coupe ce qui est long', () => {
  assert.deepEqual(appContents({ views: ['a', 'b', 'c'], inputs: [], roles: ['x'], files: 3 }, 2), [['views', ['a', 'b', '… (3)']], ['roles', ['x']]]);
});

test('les tailles par emplacement : vide veut dire sans limite', () => {
  const old = { 'homePath.maxDataSizeMB': 2048, 'coldPath.maxDataSizeMB': 0 };
  assert.deepEqual(limits({ home: 2, cold: null }, old), {});
  assert.deepEqual(limits({ home: null, cold: 1.5 }, old), { 'homePath.maxDataSizeMB': 0, 'coldPath.maxDataSizeMB': 1536 });
  assert.equal(tighter({ 'coldPath.maxDataSizeMB': 1536 }, old), true);
  assert.equal(tighter({ 'homePath.maxDataSizeMB': 1 }, old), false);
  assert.equal(tighter({ 'coldPath.maxDataSizeMB': 0 }, { 'coldPath.maxDataSizeMB': 5 }), false);
});
