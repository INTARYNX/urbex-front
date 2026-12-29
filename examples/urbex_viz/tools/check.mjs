// Verifie chaque extension sans navigateur : elles doivent se dessiner sans erreur avec des donnees d'essai.
//   node tools/check.mjs             toutes les extensions
//   node tools/check.mjs heatmap     une seule
// Chaque extension a ses donnees d'essai dans tools/fixtures/<nom>.mjs (facultatif).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// jsdom est celui du front (web/node_modules).
const require = createRequire(new URL('../../../web/package.json', import.meta.url));
const { JSDOM, VirtualConsole } = require('jsdom');

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', 'appserver', 'static', 'extensions');
const fixtures = path.join(here, 'fixtures');

const COLORS = {
  page: '#f9f9f9', surface: '#ffffff', ink: '#191919', 'ink-soft': '#666666', grid: '#e7e7e7', axis: '#c2c2c2',
  accent: '#008080', critical: '#dc3c3d',
  'series-1': '#257de0', 'series-2': '#f47230', 'series-3': '#00b894', 'series-4': '#f2a600',
  'series-5': '#ee7fac', 'series-6': '#008a17', 'series-7': '#6a4ce2', 'series-8': '#ec4647',
};
const DARK = { ...COLORS, page: '#0b0b0b', surface: '#191919', ink: '#efefef', 'ink-soft': '#9c9c9c', grid: '#303030', axis: '#474747' };

// Regles de la doc des extensions, verifiees sur le texte du fichier.
const FORBIDDEN = [
  [/innerHTML|insertAdjacentHTML|outerHTML\s*=/, 'ecrit avec innerHTML : les donnees passent par textContent'],
  [/\bfetch\s*\(|XMLHttpRequest|EventSource|WebSocket|sendBeacon/, 'appelle le reseau : le cadre le refuse'],
  [/<script[^>]+type\s*=\s*["']?module/i, 'script module : le cadre le refuse'],
  [/\bimport\s*\(|\brequire\s*\(/, 'import dynamique : le cadre le refuse'],
  [/https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'adresse externe : le cadre ne charge que les fichiers de l\'application'],
  [/getBBox|getComputedTextLength|measureText/, 'mesure le texte : indisponible hors navigateur'],
];

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const files = readdirSync(dir).filter((f) => f.endsWith('.html') && (!only.length || only.includes(f.replace(/\.html$/, ''))));

function checkSource(name, source) {
  const problems = [];
  for (const [pattern, why] of FORBIDDEN) if (pattern.test(source)) problems.push(why);
  if (!/urbex\.render\s*\(/.test(source)) problems.push('urbex.render() n\'est pas appele');
  if (!/<!--[\s\S]*?-->/.test(source)) problems.push('en-tete manquant (champs, options, clic)');
  if (!/^\s*<!--[\s\S]*?(Champs|Fields)[\s\S]*?(Options)[\s\S]*?(Clic|Click)[\s\S]*?-->/m.test(source)) problems.push('en-tete incomplet : il doit dire les champs, les options et le clic');
  return problems;
}

function run(name, source, scenario) {
  const calls = [];
  const errors = [];
  let draw = null;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  const width = scenario.width ?? 900;
  const height = scenario.height ?? 600;
  const colors = { ...(scenario.dark ? DARK : COLORS), ...(scenario.colors ?? {}) };
  const dom = new JSDOM(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>:root{${Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';')}}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:14px/1.45 system-ui,sans-serif}</style></head><body>${source}</body></html>`,
    {
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(window) {
        // Les fichiers de l'application que l'extension charge par une adresse relative.
        for (const [, file] of source.matchAll(/<script src="([^"?]+)[^"]*"/g)) window.eval(readFileSync(path.join(dir, file), 'utf8'));
        Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
        Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
        window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
        window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
        window.urbex = Object.freeze({
          render(f) { draw = f; },
          click(row, field) { calls.push({ kind: 'click', row, field }); },
          set(n, v) { calls.push({ kind: 'set', name: n, value: v }); },
        });
      },
    },
  );
  const { window } = dom;
  const state = {
    fields: scenario.fields ?? [],
    rows: scenario.rows ?? [],
    options: scenario.options ?? {},
    tokens: scenario.tokens ?? {},
    theme: { dark: Boolean(scenario.dark), colors },
    locale: scenario.locale ?? 'fr-FR',
    timeZone: scenario.timeZone ?? 'Europe/Paris',
  };
  const problems = [];
  if (!draw) return ['urbex.render() n\'a pas recu de fonction'];
  try {
    draw(state);
  } catch (e) {
    return [`erreur au dessin : ${e.message}`];
  }
  const { body } = window.document;
  if (errors.length) problems.push(`console : ${errors.join(' | ')}`);
  if (!body.children.length) problems.push('rien n\'est dessine');
  if (!body.textContent.trim() && !body.querySelector('svg, canvas, table, img')) problems.push('le dessin est vide');
  if (scenario.expect && !scenario.expect.test(dom.serialize())) problems.push(`« ${scenario.expect} » ne se trouve pas dans le dessin`);
  if (scenario.clicks) {
    const target = body.querySelector('[role="button"], button, .pick');
    if (!target) problems.push('rien de cliquable alors que le scenario le demande');
    else {
      target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      if (!calls.some((c) => c.kind === 'click' && c.row && typeof c.row === 'object')) problems.push('le clic n\'appelle pas urbex.click(row, champ)');
      if (target.getAttribute('role') === 'button' || target.tagName === 'BUTTON') {
        const before = calls.length;
        target.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        if (calls.length === before) problems.push('la touche Entree ne declenche pas le clic');
      }
    }
  }
  // Un second dessin, plus etroit : l'extension doit suivre la largeur.
  try {
    Object.defineProperty(window, 'innerWidth', { value: 380, configurable: true });
    draw(state);
  } catch (e) {
    problems.push(`erreur en largeur etroite : ${e.message}`);
  }
  dom.window.close();
  return problems;
}

// Epreuves de robustesse : mille lignes, valeurs manquantes, textes dans un nombre, negatifs, multivaleurs,
// dates en secondes, libelles tres longs, puis noms de champs avec espaces et parentheses.
function stress(scenario, rename) {
  const base = scenario.rows ?? [];
  const fields = scenario.fields ?? [];
  const names = rename ? fields.map((f, i) => ['nom de la machine', 'valeur (ms)', 'count(eval(status>=500))', 'date de debut'][i % 4]) : fields;
  const rows = [];
  const total = Math.max(1000, base.length);
  for (let i = 0; i < total; i++) {
    const source = base[i % Math.max(1, base.length)] ?? {};
    const row = {};
    fields.forEach((field, index) => {
      const value = source[field];
      const key = names[index];
      const m = i % 13;
      if (m === 0) return;
      if (m === 1) row[key] = '';
      else if (m === 2) row[key] = 'abc';
      else if (m === 3) row[key] = '-5';
      else if (m === 4) row[key] = [value, 'x'];
      else if (m === 5 && /time|date|jour|debut|fin/i.test(field)) row[key] = String(1767225600 + i);
      else if (m === 6) row[key] = `un libelle vraiment tres long ${i} qui depasse la place disponible`;
      else row[key] = value;
    });
    rows.push(row);
  }
  return { ...scenario, label: rename ? 'robustesse (noms de champs)' : 'robustesse (valeurs)', fields: names, rows, clicks: false, expect: undefined };
}

let failed = 0;
for (const file of files) {
  const name = file.replace(/\.html$/, '');
  const source = readFileSync(path.join(dir, file), 'utf8');
  const problems = checkSource(name, source);
  const fixtureFile = path.join(fixtures, `${name}.mjs`);
  let scenarios = [{ label: 'donnees par defaut', fields: ['name', 'count'], rows: [{ name: 'a', count: '3' }, { name: 'b', count: '7' }] }];
  if (existsSync(fixtureFile)) {
    const loaded = (await import(pathToFileURL(fixtureFile).href)).default;
    scenarios = Array.isArray(loaded) ? loaded : [loaded];
  }
  // Toute extension doit aussi survivre a un resultat vide, a des valeurs degradees et a des noms de champs etranges.
  const first = scenarios[0] ?? {};
  scenarios = [...scenarios,
    { ...first, label: 'resultat vide', rows: [], expect: undefined, clicks: undefined },
    stress(first, false),
    stress(first, true)];
  for (const scenario of scenarios) {
    const found = run(name, source, scenario);
    for (const p of found) problems.push(`[${scenario.label ?? 'essai'}] ${p}`);
  }
  if (problems.length) {
    failed++;
    console.log(`✗ ${name}`);
    for (const p of problems) console.log(`    ${p}`);
  } else {
    console.log(`✓ ${name} (${scenarios.length} essais)`);
  }
}
console.log(failed ? `\n${failed} extension(s) a corriger.` : `\n${files.length} extension(s) verifiee(s).`);
process.exit(failed ? 1 : 0);