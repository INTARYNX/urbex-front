// Chaque texte du code a sa traduction, et aucune traduction n'est orpheline.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import fr from './lang/fr.js';
import { LANGUAGES, tr, trn } from './i18n.js';

const here = new URL('.', import.meta.url);
const files = readdirSync(here, { recursive: true }).filter((f) => /\.(js|svelte)$/.test(f) && !/^lang|i18n|\.test\./.test(f));
const code = files.map((f) => [f, readFileSync(new URL(f.replaceAll('\\', '/'), here), 'utf8')]);
const simple = new Set(), counted = new Set();
for (const [, text] of code) {
  for (const [, key] of text.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) simple.add(key);
  for (const [, key] of text.matchAll(/\btrn\([^,]+, '[^']*', '([^']*)'/g)) counted.add(key);
}
const holes = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

test('le français couvre tous les textes, sans reste', () => {
  assert.ok(simple.size > 100);
  assert.deepEqual([...simple, ...counted].filter((k) => !Object.hasOwn(fr, k)), []);
  assert.deepEqual(Object.keys(fr).filter((k) => !simple.has(k) && !counted.has(k)), []);
  for (const [key, value] of Object.entries(fr)) for (const form of [value].flatMap((v) => (typeof v === 'string' ? v : Object.values(v)))) assert.deepEqual(holes(form), holes(key), key);
  for (const key of counted) assert.ok(fr[key].other, key);
});

test('aucun texte français ne reste dans le code', () => {
  for (const [file, text] of code) {
    const bare = text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(^|[^:'"])\/\/.*$/gm, '$1');
    const found = bare.split('\n').filter((l) => /[éèàêôçîûÉÀ«»]|\b(Aucune?|Autres?|Valeur|Titre|Tous|invalide|Jauge)\b/.test(l));
    assert.deepEqual(found, [], file);
  }
});

test('sans traduction, l’anglais sert de texte', () => {
  assert.deepEqual(Object.keys(LANGUAGES), ['en', 'fr']);
  assert.match(tr('Splunk returned error {status}', { status: 500 }), /500/);
  assert.match(trn(1, '{n} use', '{n} uses'), /^1 (use|emploi)$/);
});
