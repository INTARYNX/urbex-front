import assert from 'node:assert/strict';
import { test } from 'node:test';
import { senders, setup } from './forwarders.js';

test('une machine muette passe devant', () => {
  const rows = [
    { guid: 'a', hostname: 'web-01', last: '990', kb: '2048' },
    { guid: 'b', hostname: 'web-02', last: '700.5', kb: '0' },
    { guid: 'c', hostname: 'app-01', last: '1000' },
  ];
  assert.deepEqual(senders(rows, 1000).map((s) => [s.hostname, s.silent, s.mb]), [['web-02', true, 0], ['app-01', false, 0], ['web-01', false, 2]]);
});

const base = { host: 'idx1', path: ' /var/log/*.log ', index: 'web', sourcetype: '' };

test('urbex-forwarder envoie par la collecte HTTP', () => {
  const s = setup({ ...base, kind: 'urbex', port: 8088, ssl: true, token: 'T', verify: true });
  assert.equal(s.outputs, '[httpout]\nhttpEventCollectorToken = T\nuri = https://idx1:8088\nsslRootCAPath = $SPLUNK_HOME/etc/auth/indexer.pem\n');
  assert.equal(s.inputs, '[monitor:///var/log/*.log]\nindex = web\n');
  assert.match(setup({ ...base, kind: 'urbex', port: 8088, ssl: true, token: 'T' }).outputs, /sslVerifyServerCert = false/);
  assert.doesNotMatch(setup({ ...base, host: '::1', kind: 'urbex', port: 8088, ssl: false, token: 'T', verify: true }).outputs, /ssl|https/);
});

test('un forwarder de Splunk envoie à son port de réception', () => {
  assert.equal(setup({ ...base, host: '::1', kind: 'splunk', port: 9997 }).outputs, '[tcpout]\ndefaultGroup = indexers\n\n[tcpout:indexers]\nserver = [::1]:9997\nuseACK = true\n');
});
