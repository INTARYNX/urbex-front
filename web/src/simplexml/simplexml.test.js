// Réponses relevées sur Splunk Enterprise 10.9 avec un tableau d'essai.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluate, matches, relativeTime, strftime } from './evaluate.js';
import { names, substitute } from './tokens.js';

const tokens = { a: 'x<b>y</b> "q" &', n: '12', 'esp ace': 'espace', 'd.e': 'point', vide: '' };
const get = (n) => (Object.hasOwn(tokens, n) ? tokens[n] : undefined);
const text = (t, o) => substitute(t, get, o).text;

test('les jetons se remplacent comme dans Splunk', () => {
  assert.equal(text('$a|s$'), '"x<b>y</b> \\"q\\" &"');
  assert.equal(text('$a|u$'), 'x%3Cb%3Ey%3C%2Fb%3E%20%22q%22%20%26');
  assert.equal(text('$a|h$'), 'x&lt;b&gt;y&lt;/b&gt; &quot;q&quot; &amp;');
  assert.equal(text('$a|z$ $absent$ $absent|s$'), '$a|z$ $absent$ $absent|s$');
  assert.equal(text('$esp ace$ $d.e$ $$n$$ $n$$n$ [$vide$]'), 'espace point $n$ 1212 []');
  assert.equal(text('prix 5$ et 6$ fin'), 'prix 5$ et 6$ fin');
  assert.deepEqual(substitute('$x$ $n$ $y$', get).missing, ['x', 'y']);
  assert.deepEqual(names('$a$, $form.b$ ,c'), ['a', 'form.b', 'c']);
});

test('une expression régulière garde ses dollars', () => {
  const spl = '| rex field=x "(?<y>\\d+)$" | eval z="$n$"';
  assert.equal(text(spl), '| rex field=x "(?<y>\\d+)$" | eval z="12"');
});

test('les expressions se calculent comme dans Splunk', () => {
  const e = (s) => evaluate(s, get);
  assert.equal(e('if($n$>5,"grand","petit")'), 'grand');
  assert.equal(e('if(n>5,"nu","non")'), 'nu');
  assert.equal(e('"v=$n$"'), 'v=$n$');
  assert.equal(e('$n$+1'), '13');
  assert.equal(e('if($absent$=1,"oui","non")'), 'non');
  assert.equal(e("'n'.\"z\""), '12z');
  assert.equal(e('if(isnull($absent$),"nul","la")'), 'nul');
  assert.equal(e('strftime(0,"%Y")'), String(new Date(0).getFullYear()));
  assert.equal(e('null()'), 'null');
});

test('les conditions suivent leur priorité', () => {
  const m = (s) => matches(s, get);
  assert.ok(m("'n' == 12"));
  assert.ok(m('$n$ > 5 AND NOT $n$ > 20'));
  assert.ok(m('1=2 OR 1=1 AND 2=2'));
  assert.ok(m('like($a$, "x%") AND match($a$, "^x<")'));
  assert.ok(m('n IN (1, 12)'));
  assert.ok(!m('$absent$ != 1'));
  assert.throws(() => m("'n' eq 0"), /illisible|Unreadable/);
  assert.throws(() => m('inconnue(1)=1'), /inconnue/);
});

test('les fonctions courantes', () => {
  const e = (s) => evaluate(s, get);
  assert.equal(e('case(n<5,"a",n<20,"b",true(),"c")'), 'b');
  assert.equal(e('replace("a.b.c","\\.","-")'), 'a-b-c');
  assert.equal(e('substr("abcdef",2,3).upper("x").len("été")'), 'bcdX3');
  assert.equal(e('mvjoin(split("a,b",","),"|")'), 'a|b');
  assert.equal(e('round(2.345,2)'), '2.35');
  assert.equal(e('tostring(3661,"duration")'), '01:01:01');
  assert.equal(e('if(cidrmatch("10.0.0.0/8","10.2.3.4"),1,0)'), '1');
});

test('les dates relatives', () => {
  const now = new Date(2026, 11, 27, 15, 42, 7).getTime() / 1000;
  const at = (s) => strftime(relativeTime(now, s), '%F %T');
  assert.equal(at('-1h@h'), '2026-12-27 14:00:00');
  assert.equal(at('@d'), '2026-12-27 00:00:00');
  assert.equal(at('-7d@w1'), '2026-12-14 00:00:00');
  assert.equal(at('-1mon@mon'), '2026-11-01 00:00:00');
  assert.equal(at('now'), '2026-12-27 15:42:07');
});
