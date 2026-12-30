// Checks the gallery dashboard: it is the one that left 16 panels empty on a real Splunk.
//   node tools/check-galerie.mjs
// 1. the XML reads; 2. no search writes "\r" or "\n" literally (Splunk does not read them
// as line breaks and the numbers become text); 3. each cited visualization exists;
// 4. a token entrusted through "urbex.tokens" matches the ".set" option of the same panel, and vice versa.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(new URL('../../../web/package.json', import.meta.url));
const { JSDOM } = require('jsdom');

const here = path.dirname(fileURLToPath(import.meta.url));
const view = path.join(here, '..', 'default', 'data', 'ui', 'views', 'galerie.xml');
const dir = path.join(here, '..', 'appserver', 'static', 'extensions');

const text = readFileSync(view, 'utf8');
const problems = [];

const dom = new JSDOM(text, { contentType: 'text/xml' });
const doc = dom.window.document;
const broken = doc.querySelector('parsererror');
if (broken) problems.push(`le XML ne se lit pas : ${broken.textContent.slice(0, 200)}`);

const names = (list) => String(list ?? '').split(',').map((s) => s.trim().replace(/^\$|\$$/g, '')).filter(Boolean);

let panels = 0;
for (const viz of doc.querySelectorAll('viz')) {
  panels++;
  const type = viz.getAttribute('type') ?? '';
  const [app, nom] = type.split('.');
  if (app !== 'urbex_viz') { problems.push(`[${type}] ce n'est pas une visualisation de l'application`); continue; }
  if (!existsSync(path.join(dir, `${nom}.html`))) problems.push(`[${nom}] le fichier extensions/${nom}.html n'existe pas`);

  const options = new Map([...viz.querySelectorAll('option')].map((o) => [o.getAttribute('name') ?? '', o.textContent.trim()]));
  const lent = names(options.get('urbex.tokens'));
  const set = options.get(`urbex_viz.${nom}.set`);
  if (set && !lent.includes(set)) problems.push(`[${nom}] l'option .set nomme « ${set} » mais « urbex.tokens » ne le cite pas`);
  for (const j of lent) if (j !== set) problems.push(`[${nom}] « urbex.tokens » cite « ${j} » sans option .set correspondante`);

  for (const query of viz.querySelectorAll('query')) {
    const q = query.textContent ?? '';
    const bad = q.match(/\\[rn]/g);
    if (bad) problems.push(`[${nom}] la recherche ecrit ${bad.length} fois « ${bad[0]} » en toutes lettres : Splunk n'y lit pas de retour a la ligne`);
    if (!/makeresults/.test(q)) problems.push(`[${nom}] la recherche ne fabrique pas ses donnees (makeresults) : elle lirait un index`);
  }
}

for (const input of doc.querySelectorAll('input')) {
  const token = input.getAttribute('token');
  if (token && !input.querySelector('default')) problems.push(`le champ « ${token} » n'a pas de valeur par defaut`);
}

if (problems.length) {
  console.log('✗ galerie.xml');
  for (const p of problems) console.log(`    ${p}`);
  console.log(`\n${problems.length} probleme(s) a corriger.`);
  process.exit(1);
}
console.log(`✓ galerie.xml : ${panels} panneaux, tous lisibles, jetons coherents.`);
