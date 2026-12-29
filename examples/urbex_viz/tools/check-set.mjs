// Verifie le filtrage au clic : quand l'auteur du tableau confie un jeton, un clic doit appeler urbex.set.
//   node tools/check-set.mjs          toutes les extensions qui savent filtrer
//   node tools/check-set.mjs treemap  une seule
// Une extension sans jeton confie ne doit jamais appeler urbex.set.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(new URL('../../../web/package.json', import.meta.url));
const { JSDOM, VirtualConsole } = require('jsdom');

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', 'appserver', 'static', 'extensions');
const fixtures = path.join(here, 'fixtures');
const TOKEN = 'choix';

const COLORS = {
  page: '#f9f9f9', surface: '#ffffff', ink: '#191919', 'ink-soft': '#666666', grid: '#e7e7e7', axis: '#c2c2c2',
  accent: '#008080', critical: '#dc3c3d',
  'series-1': '#257de0', 'series-2': '#f47230', 'series-3': '#00b894', 'series-4': '#f2a600',
  'series-5': '#ee7fac', 'series-6': '#008a17', 'series-7': '#6a4ce2', 'series-8': '#ec4647',
};

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.html') && (!only.length || only.includes(f.replace(/\.html$/, ''))))
  .filter((f) => /Options[\s\S]*?\bset \([\s\S]*?-->/.test(readFileSync(path.join(dir, f), 'utf8')));

/** Dessine un essai, puis declenche `geste` sur chaque element cliquable jusqu'a un premier effet. */
function run(source, scenario, { lend, gesture }) {
  const calls = [];
  const errors = [];
  let draw = null;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  const dom = new JSDOM(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>:root{${Object.entries(COLORS).map(([k, v]) => `--${k}:${v}`).join(';')}}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:14px/1.45 system-ui,sans-serif}</style></head><body>${source}</body></html>`,
    {
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(window) {
        for (const [, file] of source.matchAll(/<script src="([^"?]+)[^"]*"/g)) window.eval(readFileSync(path.join(dir, file), 'utf8'));
        Object.defineProperty(window, 'innerWidth', { value: scenario.width ?? 900, configurable: true });
        Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });
        window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
        window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
        window.urbex = Object.freeze({
          render(f) { draw = f; },
          click(row, field) { calls.push({ kind: 'click', row, field }); },
          set(name, value) { calls.push({ kind: 'set', name, value }); },
        });
      },
    },
  );
  const { window } = dom;
  if (!draw) { dom.window.close(); return { problems: ['urbex.render() n\'a pas recu de fonction'], calls }; }
  const state = {
    fields: scenario.fields ?? [],
    rows: scenario.rows ?? [],
    options: lend ? { ...(scenario.options ?? {}), set: TOKEN } : { ...(scenario.options ?? {}) },
    tokens: lend ? { [TOKEN]: '-' } : {},
    theme: { dark: false, colors: COLORS },
    locale: 'fr-FR',
    timeZone: 'Europe/Paris',
  };
  const problems = [];
  try {
    draw(state);
  } catch (e) {
    dom.window.close();
    return { problems: [`erreur au dessin : ${e.message}`], calls };
  }
  const targets = [...window.document.body.querySelectorAll('[role="button"], button, .pick')];
  let hit = null;
  for (const target of targets) {
    const before = calls.length;
    if (gesture === 'clic') target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    else target.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const fresh = calls.slice(before);
    const set = fresh.find((c) => c.kind === 'set');
    if (set) { hit = { set, click: fresh.find((c) => c.kind === 'click') }; break; }
  }
  if (errors.length) problems.push(`console : ${errors.join(' | ')}`);
  dom.window.close();
  return { problems, calls, targets: targets.length, hit };
}

let failed = 0;
for (const file of files) {
  const name = file.replace(/\.html$/, '');
  const source = readFileSync(path.join(dir, file), 'utf8');
  const fixtureFile = path.join(fixtures, `${name}.mjs`);
  let scenarios = [{ label: 'donnees par defaut', fields: ['name', 'count'], rows: [{ name: 'a', count: '3' }, { name: 'b', count: '7' }] }];
  if (existsSync(fixtureFile)) {
    const loaded = (await import(pathToFileURL(fixtureFile).href)).default;
    scenarios = Array.isArray(loaded) ? loaded : [loaded];
  }
  const scenario = scenarios[0] ?? {};
  const problems = [];

  for (const gesture of ['clic', 'touche']) {
    const { problems: own, targets, hit } = run(source, scenario, { lend: true, gesture });
    problems.push(...own);
    if (!targets) problems.push(`[${gesture}] rien de cliquable`);
    else if (!hit) problems.push(`[${gesture}] aucun element cliquable ne change le jeton`);
    else {
      if (hit.set.name !== TOKEN) problems.push(`[${gesture}] le jeton change est « ${hit.set.name} » au lieu de « ${TOKEN} »`);
      if (typeof hit.set.value !== 'string' || !hit.set.value.trim()) problems.push(`[${gesture}] la valeur du jeton est vide`);
      if (gesture === 'clic' && !hit.click) problems.push('[clic] le clic n\'appelle plus urbex.click(row, champ)');
    }
  }

  const { problems: own, calls } = run(source, scenario, { lend: false, gesture: 'clic' });
  problems.push(...own);
  if (calls.some((c) => c.kind === 'set')) problems.push('[sans jeton] urbex.set est appele alors qu\'aucun jeton n\'est confie');
  if (!calls.some((c) => c.kind === 'click')) problems.push('[sans jeton] le clic n\'appelle pas urbex.click(row, champ)');

  if (problems.length) {
    failed++;
    console.log(`✗ ${name}`);
    for (const p of problems) console.log(`    ${p}`);
  } else {
    console.log(`✓ ${name}`);
  }
}
console.log(failed ? `\n${failed} extension(s) a corriger.` : `\n${files.length} extension(s) filtrantes verifiee(s).`);
process.exit(failed ? 1 : 0);
