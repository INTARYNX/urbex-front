// Regenere le catalogue du README a partir des en-tetes des extensions.
//   node tools/doc.mjs        (depuis examples/urbex_viz)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'appserver', 'static', 'extensions');
const readme = path.join(root, 'README.md');

const SECTIONS = { champs: 'champs', fields: 'champs', options: 'options', clic: 'clic', click: 'clic' };
const sections = readdirSync(dir).filter((f) => f.endsWith('.html')).sort().map((file) => {
  const name = file.replace(/\.html$/, '');
  const header = (readFileSync(path.join(dir, file), 'utf8').match(/^<!--([\s\S]*?)-->/) ?? [, ''])[1];
  const parts = { description: [], champs: [], options: [], clic: [] };
  let current = 'description';
  for (const line of header.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const found = line.match(/^(Champs|Fields|Options|Clic|Click)\s*:\s*(.*)$/i);
    if (found) {
      current = SECTIONS[found[1].toLowerCase()];
      parts[current].push(found[2]);
    } else {
      parts[current].push(line);
    }
  }
  // La premiere ligne de l'en-tete est « nom : ce que montre la visualisation ».
  const description = parts.description.join(' ').replace(new RegExp(`^${name}\\s*:\\s*`), '');
  const block = [`### \`urbex_viz.${name}\``, '', description, ''];
  for (const [key, label] of [['champs', 'Champs'], ['options', 'Options'], ['clic', 'Clic']]) {
    if (parts[key].length) block.push(`- **${label}** — ${parts[key].join(' ')}`);
  }
  return block.join('\n');
});

const text = readFileSync(readme, 'utf8');
const [before, rest] = text.split('<!-- catalogue:debut -->');
const [, after] = (rest ?? '').split('<!-- catalogue:fin -->');
if (before === undefined || after === undefined) throw new Error('les reperes du catalogue ne se trouvent pas dans README.md');
writeFileSync(readme, `${before}<!-- catalogue:debut -->\n\n${sections.join('\n\n')}\n\n<!-- catalogue:fin -->${after}`);
console.log(`${sections.length} visualisations decrites dans README.md`);