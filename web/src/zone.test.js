import test from 'node:test';
import assert from 'node:assert/strict';
import { fromInput, fromWall, offset, setZone, timeZone, toInput } from './zone.js';
import { relativeTime, strftime } from './simplexml/evaluate.js';

const at = (text) => Date.parse(text);
const inZone = (tz, run) => {
  setZone(tz);
  try { run(); } finally { setZone(''); }
};

test('les heures murales suivent le fuseau du compte', () => {
  inZone('Europe/Paris', () => {
    assert.equal(offset(at('2026-07-01T00:00:00Z')), 7200e3);
    assert.equal(offset(at('2026-12-01T00:00:00.250Z')), 3600e3);
    assert.equal(toInput(at('2026-10-26T07:33:20Z')), '2026-10-26T08:33:20');
    assert.equal(fromInput('2026-10-26T08:33:20'), at('2026-10-26T07:33:20Z'));
    assert.equal(fromInput('2026-10-26T08:33'), at('2026-10-26T07:33:00Z'));
    // 2 h 30 existe deux fois le 25 octobre, et n'existe pas le 29 mars.
    assert.equal(fromInput('2026-10-25T02:30'), at('2026-10-25T01:30:00Z'));
    assert.equal(fromInput('2026-03-29T02:30'), at('2026-03-29T01:30:00Z'));
  });
  inZone('Asia/Kolkata', () => assert.equal(toInput(0), '1970-01-01T05:30:00'));
});

test('un fuseau inconnu du navigateur laisse le sien', () => {
  inZone('Nulle/Part', () => {
    assert.equal(timeZone, undefined);
    assert.equal(fromWall(new Date(Date.UTC(2026, 0, 5, 10))), new Date(2026, 0, 5, 10).getTime());
  });
});

test('les tableaux de bord calculent dans le fuseau du compte', () => {
  inZone('Europe/Paris', () => {
    const noon = at('2026-10-26T11:00:00Z') / 1000;
    const shown = (spec) => strftime(relativeTime(noon, spec), '%F %T %z');
    assert.equal(shown('@d'), '2026-10-26 00:00:00 +0100');
    assert.equal(shown('-1d@d'), '2026-10-25 00:00:00 +0200');
    assert.equal(shown('-2d'), '2026-10-24 12:00:00 +0200');
    assert.equal(shown('-48h'), '2026-10-24 13:00:00 +0200');
    assert.equal(shown('@mon'), '2026-10-01 00:00:00 +0200');
    // La seconde fois où il est 2 h 30.
    const twice = at('2026-10-25T01:30:00Z') / 1000;
    assert.equal(relativeTime(twice, 'now'), twice);
    assert.equal(relativeTime(twice, '@h'), twice - 1800);
    const late = at('2026-03-30T10:00:00Z') / 1000;
    assert.equal(strftime(relativeTime(late, '-1mon'), '%F'), '2026-03-02');
    assert.equal(strftime(relativeTime(late, '-1mon@mon'), '%F'), '2026-02-01');
    assert.equal(shown('@w1'), '2026-10-26 00:00:00 +0100');
  });
});
