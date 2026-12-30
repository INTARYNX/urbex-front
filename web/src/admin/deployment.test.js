import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appChanges, classValues, clientConf, draftOf, machines, restarts } from './deployment.js';

const cls = { name: 'web', 'whitelist.10': 'c', 'whitelist.0': 'a', 'whitelist.2': 'b', 'whitelist-size': 3, 'blacklist.0': 'x', machineTypesFilter: 'linux-*', restartSplunkd: true };
const apps = [{ name: 'nginx', serverclasses: ['web'], restartSplunkd: true }, { name: 'sortie', serverclasses: [] }];

test('une classe inchangée n’envoie rien', () => {
  const d = draftOf(cls, apps);
  assert.equal(d.include, 'a\nb\nc');
  assert.deepEqual(d.apps, ['nginx']);
  assert.deepEqual(classValues(d, cls, apps), {});
  assert.deepEqual(appChanges(d, cls, apps), { set: [], remove: [] });
});

test('changer une liste envoie les deux', () => {
  const d = { ...draftOf(cls, apps), include: ' z \n\n', machines: '' };
  assert.deepEqual(classValues(d, cls, apps), { 'whitelist.0': 'z', 'blacklist.0': 'x', machineTypesFilter: '' });
  assert.deepEqual(classValues({ ...d, include: '', exclude: '', machines: 'linux-*', restart: false }, cls, apps), { 'whitelist.0': '', restartSplunkd: 0 });
});

test('une nouvelle classe et ses applications', () => {
  const d = { ...draftOf(null, apps), include: '*', apps: ['sortie'] };
  assert.deepEqual(classValues(d, null, apps), { 'whitelist.0': '*', restartSplunkd: 1 });
  assert.deepEqual(appChanges(d, null, apps), { set: [{ name: 'sortie' }], remove: [] });
  assert.deepEqual(appChanges({ ...d, apps: ['sortie'] }, cls, apps), { set: [{ name: 'sortie' }], remove: ['nginx'] });
});

test('le redémarrage se lit et se règle sur les applications', () => {
  const plain = { ...cls, restartSplunkd: false };
  const d = draftOf(plain, apps);
  assert.equal(d.restart, true);
  assert.deepEqual(classValues(d, plain, apps), {});
  assert.deepEqual(appChanges({ ...d, apps: ['nginx', 'sortie'] }, plain, apps).set, [{ name: 'sortie', restart: true }]);
  assert.deepEqual(appChanges({ ...d, restart: false }, plain, apps).set, [{ name: 'nginx', restart: false }]);
  const mixed = [...apps, { name: 'autre', serverclasses: ['web'], restartSplunkd: '0' }];
  assert.deepEqual(restarts(plain, mixed), { some: ['nginx'], all: false });
  assert.deepEqual(appChanges({ ...draftOf(plain, mixed), restart: true }, plain, mixed).set, [{ name: 'autre', restart: true }]);
});

test('une machine muette ou en échec passe devant', () => {
  const l = machines([
    { hostname: 'a', lastPhoneHomeTime: 990, applications: { x: { result: 'Ok', failedReason: "''" } }, serverClasses: { web: {} } },
    { hostname: 'b', lastPhoneHomeTime: '980', applications: { x: { result: 'Fail', failedReason: "'disque plein'" }, y: { result: '' } } },
    { hostname: 'c', lastPhoneHomeTime: 100 },
  ], 1000);
  assert.deepEqual(l.map((m) => m.hostname), ['c', 'b', 'a']);
  assert.deepEqual(l[1].apps, [{ name: 'x', state: 'failed', reason: 'disque plein' }, { name: 'y', state: 'unknown', reason: '' }]);
  assert.deepEqual([l[2].classes, l[2].apps[0].reason, l[0].silent], [['web'], '', true]);
});

test('le fichier de la machine', () => assert.match(clientConf(' ds:8089 '), /^\[deployment-client\]\n\n\[target-broker:deploymentServer\]\ntargetUri = ds:8089\n$/));
