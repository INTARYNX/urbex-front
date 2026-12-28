import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventsSearch, previewSearch, restarts, toConf, toForm } from './input.js';

const conf = {
  name: 'commandes', connection: 'boutique', query: 'SELECT * FROM c WHERE id > ? ORDER BY id', mode: 'rising', interval: '60', index: 'ventes', sourcetype: 's',
  tail_rising_column_name: 'id', tail_rising_column_init_ckpt_value: '{"value":"5","columnType":4}', index_time_mode: 'current',
};

test('une lecture planifiée fait l’aller-retour', () => {
  const form = toForm(conf);
  assert.equal(form.start, '5');
  const back = toConf(form, conf);
  assert.ok(!('name' in back) && !('tail_rising_column_init_ckpt_value' in back));
  for (const [k, v] of Object.entries(back)) assert.equal(v, conf[k], k);
  assert.equal(restarts(form, conf), false);
  assert.equal(restarts({ ...form, start: '0' }, conf), true);
  assert.equal(restarts({ ...form, interval: '300' }, conf), false);
  assert.equal(toConf({ ...form, start: '0' }, conf).tail_rising_column_init_ckpt_value, '{"value":"0"}');
});

test('une nouvelle lecture n’écrit que ce qui lui sert', () => {
  const values = toConf({ ...toForm(), name: ' a ', connection: 'c', query: 'SELECT 1', sourcetype: 's' });
  assert.deepEqual(values, { name: 'a', connection: 'c', query: 'SELECT 1', mode: 'batch', interval: '3600', index: 'main', sourcetype: 's', index_time_mode: 'current' });
  const dated = toConf({ ...toForm(), dated: true, dateColumn: 'd' });
  assert.equal(dated.input_timestamp_column_name, 'd');
  assert.ok(!('input_timestamp_format' in dated));
});

test('l’aperçu protège la requête', () => {
  const form = { connection: 'c', query: 'SELECT "a\\b" FROM t WHERE d > ? ', rising: true, start: '1,5' };
  assert.equal(previewSearch(form), '| dbxquery connection="c" query="SELECT \\"a\\\\b\\" FROM t WHERE d > ?" params="\\"1,5\\"" maxrows=10');
  assert.ok(!previewSearch({ ...form, rising: false }).includes('params'));
  assert.equal(eventsSearch({ name: 'x', index: 'default' }), 'index="main" source="x"');
});
