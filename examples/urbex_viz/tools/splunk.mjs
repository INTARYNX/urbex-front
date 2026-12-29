// Fabrique ce que Splunk Web attend pour montrer les visualisations : un visualization.js par extension,
// avec ses réglages (formatter.html) et default/visualizations.conf. Le dessin reste celui de extensions/<nom>.html.
//   node tools/splunk.mjs            écrit les fichiers
//   node tools/splunk.mjs --check    dit s'ils sont à jour
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { page } from '../../../web/src/extension/frame.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const read = (...p) => readFileSync(path.join(...p), 'utf8').replaceAll('\r\n', '\n');

// Nom montré par Splunk, hauteur d'un panneau, et fin de recherche qui donne les bons champs.
const VIZ = {
  boxplot: ['Boîtes à moustaches', 300, '| table service duree'],
  bullet: ['Objectifs', 420, '| stats avg(charge) AS charge by host | eval cible=80'],
  calendar: ['Calendrier', 330, '| timechart span=1d count'],
  choropleth: ['Carte du monde par pays', 380, '| iplocation clientip | stats count by Country'],
  funnel: ['Entonnoir', 420, '| stats count by etape'],
  heatmap: ['Matrice de chaleur', 300, '| stats count by host date_hour'],
  histogram: ['Histogramme', 300, '| table duree'],
  pareto: ['Pareto', 380, '| top limit=0 uri showperc=f'],
  sankey: ['Flux', 320, '| stats count by source cible'],
  sparklines: ['Courbes par ligne', 250, '| bin _time span=1m | stats count by _time host | stats list(count) AS courbe by host'],
  swimlane: ['Couloirs', 250, '| table service _time duration state'],
  treemap: ['Treemap', 460, '| stats count by sourcetype index | table sourcetype count index'],
  waterfall: ['Cascade', 400, '| table poste variation'],
};

const css = read(here, 'apercu.html');
const palette = (selector) => Object.fromEntries([...css.match(new RegExp(`${selector} \\{([^}]*)\\}`))[1].matchAll(/--([\w-]+): (#\w+)/g)].map((m) => [m[1], m[2]]));
const palettes = { light: palette(':root'), dark: palette('body\\.dark') };

/** En-tête d'une extension : ce qu'elle montre, et ses options avec leur explication. */
function describe(name) {
  const header = read(root, 'appserver/static/extensions', `${name}.html`).match(/^<!--([\s\S]*?)-->/)[1].replace(/\s+/g, ' ');
  const what = header.match(/ : (.*?) Champs : /)[1];
  const options = [];
  let depth = 0, start = 0, waiting = [];
  const text = `${header.match(/ Options : (.*?) Clic : /)[1].replace(/\.$/, '')},`;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && !depth) {
      const [, option, help] = text.slice(start, i).trim().match(/^(\w+)(?: \((.*)\))?$/s) ?? [];
      if (!option) throw new Error(`${name} : option illisible « ${text.slice(start, i)} »`);
      waiting.push(option);
      // « min, max (bornes) » : la même explication pour les deux.
      if (help) { options.push(...waiting.map((o) => [o, help])); waiting = []; }
      start = i + 1;
    }
  }
  return { what, options };
}

const html = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const files = new Map();
const conf = ['# Écrit par tools/splunk.mjs.'];
const adapter = read(here, 'adaptateur.js');
const names = readdirSync(path.join(root, 'appserver/static/extensions')).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)).sort();
for (const name of names) {
  const [label, height, fragment] = VIZ[name] ?? [];
  if (!label) throw new Error(`${name} manque dans VIZ`);
  const { what, options } = describe(name);
  const dir = `appserver/static/visualizations/${name}`;
  const fill = { NOM: name, BRIDGE: JSON.stringify(read(root, '../../web/src/extension/bridge.js')), PALETTES: JSON.stringify(palettes), PAGE: page.toString().replaceAll('\r\n', '\n') };
  files.set(`${dir}/visualization.js`, adapter.replace(/__(NOM|BRIDGE|PALETTES|PAGE)__/g, (_, k) => fill[k]).replace('Écrit par tools/splunk.mjs : ne pas modifier ici. ', 'Écrit par tools/splunk.mjs depuis tools/adaptateur.js : ne pas modifier ici. '));
  files.set(`${dir}/visualization.css`, '.urbex-viz { height: 100%; overflow: auto; box-sizing: border-box; padding: 0 10px; }\n.urbex-viz iframe { display: block; width: 100%; height: 100%; border: 0; }\n');
  files.set(`${dir}/formatter.html`, `<form class="splunk-formatter-section" section-label="Options">\n${options.map(([o, help]) => `  <splunk-control-group label="${o}" help="${html(help)}">\n    <splunk-text-input name="{{VIZ_NAMESPACE}}.${o}"></splunk-text-input>\n  </splunk-control-group>`).join('\n')}\n</form>\n`);
  conf.push('', `[${name}]`, `label = ${label} (urbex)`, `description = ${what[0].toUpperCase()}${what.slice(1)}`, `search_fragment = ${fragment}`, `default_height = ${height}`);
}
files.set('default/visualizations.conf', `${conf.join('\n')}\n`);

const old = [...files].filter(([f, text]) => !existsSync(path.join(root, f)) || read(root, f) !== text).map(([f]) => f);
if (process.argv.includes('--check')) {
  console.log(old.length ? `✗ à refabriquer avec node tools/splunk.mjs :\n    ${old.join('\n    ')}` : `✓ ${names.length} visualisations à jour pour Splunk Web.`);
  process.exit(old.length ? 1 : 0);
}
for (const f of old) {
  mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
  writeFileSync(path.join(root, f), files.get(f));
}
console.log(`${names.length} visualisations pour Splunk Web, ${old.length} fichier(s) écrit(s).`);
