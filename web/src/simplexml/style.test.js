import assert from 'node:assert/strict';
import { test } from 'node:test';
import { framed, localUrl, localUrls, staticFile } from './style.js';

test('un fichier vient de l’app du tableau, ou de celle qu’il nomme', () => {
  assert.equal(staticFile('web', 'a.css'), '/en-US/static/app/web/a.css');
  assert.equal(staticFile('web', ' css/a b.css '), '/en-US/static/app/web/css/a%20b.css');
  assert.equal(staticFile('web', 'autre:a.css'), '/en-US/static/app/autre/a.css');
  assert.equal(staticFile('web', '../../../services/x.css'), null);
});

test('seules les adresses des apps passent', () => {
  const base = '/en-US/static/app/web/css/a.css';
  for (const [url, expected] of [
    ['fond.png', '/en-US/static/app/web/css/fond.png'],
    ['../fond.png', '/en-US/static/app/web/fond.png'],
    ['/static/app/web/x.png', '/en-US/static/app/web/x.png'],
    ['/fr-FR/static/@abc:0/app/web/x.png?v=1', '/en-US/static/app/web/x.png?v=1'],
    ['../../../../../services/x', null],
    ['/static/app/web/../../../services/x', null],
    ['/static/app/web/..%2f..%2fx', null],
    ['//ailleurs/x.png', null],
    ['/\\ailleurs/x.png', null],
    ['https://ailleurs/x.png', null],
    ['javascript:alert(1)', null],
  ]) assert.equal(localUrl(url, base), expected, url);
  assert.equal(localUrl('fond.png'), null);
});

test('la page devient le cadre du tableau', () => {
  for (const [from, to] of [
    ['body', ':scope'],
    [':root, .a', ':scope, .a'],
    ['html body.locale-en > .dashboard-body .x', ':scope .dashboard-body .x'],
    ['.a:is(.b, body), bodyguard', '.a:is(.b, body), bodyguard'],
    ['body.autre .x', 'body.autre .x'],
  ]) assert.equal(framed(from), to);
});

test('le CSS ne charge rien d’ailleurs', () => {
  const css = (s) => localUrls(s, '/en-US/static/app/web/a.css');
  assert.equal(css('a { background: url("x.png") red; }'), 'a { background: url("/en-US/static/app/web/x.png") red; }');
  assert.equal(css('a { background: url("https://e/x") red; }'), 'a { background: none red; }');
  assert.equal(css('a { --v: url(https://e/x); mask: url(#m); }'), 'a { --v: none; mask: url(#m); }');
  assert.equal(css('a { --v: \\75rl(https://e/x); color: red; }'), 'a {  color: red; }');
  assert.equal(css('a { background: image-set("https://e/x" 1x); }'), 'a { background: none; }');
  assert.equal(css('a { background: url("data:image/png;base64,AA=="); }'), 'a { background: url("data:image/png;base64,AA=="); }');
});
