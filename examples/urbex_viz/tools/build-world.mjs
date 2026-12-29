// Fabrique appserver/static/extensions/world.js : les contours des pays, prets pour le choropleth.
//   node tools/build-world.mjs        (depuis examples/urbex_viz)
// Source : world-atlas/countries-110m.json (Natural Earth, domaine public ; world-atlas, licence ISC).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(new URL('../../../web/package.json', import.meta.url));
const topo = require('world-atlas/countries-110m.json');

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Noms raccourcis de Natural Earth que la table des regions ne reconnait pas.
const ALIASES = {
  unitedstatesofamerica: 'US', demrepcongo: 'CD', congo: 'CG', bosniaandherz: 'BA', macedonia: 'MK',
  ssudan: 'SS', wsahara: 'EH', frsantarcticlands: 'TF', falklandis: 'FK', solomonis: 'SB',
  dominicanrep: 'DO', centralafricanrep: 'CF', eqguinea: 'GQ', kosovo: 'XK', myanmar: 'MM', laos: 'LA',
  northkorea: 'KP', southkorea: 'KR', russia: 'RU', tanzania: 'TZ', vietnam: 'VN', iran: 'IR', syria: 'SY',
  moldova: 'MD', bolivia: 'BO', venezuela: 'VE', brunei: 'BN', timorleste: 'TL', taiwan: 'TW', palestine: 'PS',
  ivorycoast: 'CI', cotedivoire: 'CI', capeverde: 'CV', swaziland: 'SZ', eswatini: 'SZ', czechrepublic: 'CZ',
  trinidadandtobago: 'TT', turkey: 'TR', turkiye: 'TR', unitedstates: 'US', russianfederation: 'RU',
  southafrica: 'ZA', unitedarabemirates: 'AE', papuanewguinea: 'PG', newzealand: 'NZ', newcaledonia: 'NC',
};
// Deux territoires que Natural Earth trace a part et qui n'ont pas de code ISO : on les rend a leur pays.
const MERGE = { ncyprus: '196', somaliland: '706' };
// Noms courants que ni Natural Earth ni la table des regions ne donnent.
const ALT = {
  US: ['USA', 'America', 'United States of America'], GB: ['UK', 'Great Britain', 'Britain', 'England'],
  AE: ['UAE', 'Emirates'], CD: ['DRC', 'Democratic Republic of the Congo', 'Congo-Kinshasa', 'Zaire'],
  CG: ['Congo-Brazzaville', 'Republic of the Congo'], RU: ['Russian Federation'],
  KR: ['Republic of Korea', 'Korea, South'], KP: ['DPRK', 'Korea, North'], CZ: ['Czech Republic'],
  SZ: ['Swaziland'], MK: ['FYROM', 'North Macedonia'], TZ: ['United Republic of Tanzania'],
  VN: ['Viet Nam'], LA: ['Lao PDR'], IR: ['Islamic Republic of Iran'], SY: ['Syrian Arab Republic'],
  MD: ['Republic of Moldova'], VE: ['Bolivarian Republic of Venezuela'], BN: ['Brunei Darussalam'],
  TL: ['East Timor'], TW: ['Republic of China'], PS: ['Palestinian Territories', 'State of Palestine'],
  CI: ['Ivory Coast'], XK: ['Kosovo'], BO: ['Bolivia'], FM: ['Micronesia'], SH: ['Saint Helena'],
  FK: ['Malvinas'], MM: ['Burma'], HK: ['Hong Kong'], MO: ['Macau'],
};

// Table des regions : un code a deux lettres -> son nom, dans les deux langues.
const regions = { en: new Intl.DisplayNames(['en'], { type: 'region' }), fr: new Intl.DisplayNames(['fr'], { type: 'region' }) };
// Deux codes peuvent porter le meme nom : on garde celui que l'ISO 3166-1 reconnait.
// Codes obsoletes ou reserves que la table des regions confond avec les vrais : on choisit le bon.
const PREFER = {
  vietnam: 'VN', unitedkingdom: 'GB', greece: 'GR', curacao: 'CW', germany: 'DE', myanmar: 'MM',
  serbia: 'RS', vanuatu: 'VU', yemen: 'YE', zimbabwe: 'ZW',
};
const byName = new Map();
const ambiguous = [];
for (let a = 65; a <= 90; a++) {
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a) + String.fromCharCode(b);
    const name = regions.en.of(code);
    if (!name || name === code) continue;
    const key = norm(name);
    if (byName.has(key)) {
      ambiguous.push(`${name} : ${byName.get(key)} et ${code}`);
      if (PREFER[key] === code) byName.set(key, code);
    } else {
      byName.set(key, code);
    }
  }
}

// Contours : le topojson code des arcs relatifs, on les remet en longitude et latitude.
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * sx + tx, y * sy + ty];
  });
});
// Un anneau qui franchit l'antimeridien (Russie, Fidji, Antarctique) est rendu continu :
// la longitude depasse alors 180, et la partie hors carte est coupee au dessin.
const unwrap = (points) => {
  const out = [];
  let shift = 0;
  let previous = null;
  for (const [lon, lat] of points) {
    if (previous !== null) {
      const gap = lon + shift - previous;
      if (gap > 180) shift -= 360;
      else if (gap < -180) shift += 360;
    }
    previous = lon + shift;
    out.push([previous, lat]);
  }
  return out;
};
const ring = (indexes) => {
  const points = [];
  for (const i of indexes) {
    const arc = i < 0 ? [...arcs[~i]].reverse() : arcs[i];
    for (const p of arc) {
      const last = points.at(-1);
      if (!last || last[0] !== p[0] || last[1] !== p[1]) points.push(p);
    }
  }
  // Deux decimales : 0,01 degre, bien moins qu'un pixel a l'echelle d'un tableau de bord.
  return unwrap(points).flatMap(([lon, lat]) => [+lon.toFixed(2), +lat.toFixed(2)]);
};
const ringsOf = (geometry) => (geometry.type === 'Polygon' ? [geometry.arcs] : geometry.arcs).flatMap((polygon) => polygon.map(ring));

const countries = new Map();
const pending = [];
for (const geometry of topo.objects.countries.geometries) {
  const id = String(geometry.id);
  const name = geometry.properties.name;
  const target = MERGE[norm(name)];
  if (target) {
    // Le pays d'accueil peut venir apres dans le fichier : on fusionne a la fin.
    pending.push({ name, target, rings: ringsOf(geometry) });
    continue;
  }
  const a2 = byName.get(norm(name)) ?? ALIASES[norm(name)] ?? null;
  countries.set(id, {
    id, a2, name,
    en: a2 ? regions.en.of(a2) : null,
    fr: a2 ? regions.fr.of(a2) : null,
    alt: a2 ? ALT[a2] ?? [] : [],
    rings: ringsOf(geometry),
  });
}
const merged = [];
for (const { name, target, rings } of pending) {
  const host = countries.get(target);
  if (host) {
    host.rings.push(...rings);
    merged.push(`${name} -> ${host.name}`);
  } else {
    console.log(`attention : ${name} n'a pas trouve le pays ${target}`);
  }
}

const list = [...countries.values()].sort((a, b) => a.name.localeCompare(b.name));
const unknown = list.filter((c) => !c.a2);
const points = list.reduce((n, c) => n + c.rings.reduce((m, r) => m + r.length / 2, 0), 0);

const lines = list.map((c) => `  ${JSON.stringify(c)},`).join('\n');
const source = `// Fichier fabrique par tools/build-world.mjs : ne pas le modifier a la main.
// Contours des pays, d'apres Natural Earth 110m (domaine public) par world-atlas (licence ISC).
// Chaque pays : id (ISO 3166-1 numerique), a2 (ISO 3166-1 alpha-2), name (Natural Earth), en et fr
// (noms de la table des regions), alt (autres noms courants), rings (anneaux de [longitude, latitude]
// aplatis ; un anneau qui franchit l'antimeridien depasse 180).
window.urbexWorld = {
  countries: [
${lines}
  ],
};
`;
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'appserver', 'static', 'extensions', 'world.js');
writeFileSync(out, source);

console.log(`${list.length} pays, ${points} points, ${(source.length / 1024).toFixed(0)} Ko`);
console.log(`sans code a deux lettres : ${unknown.map((c) => `${c.name} (${c.id})`).join(', ') || 'aucun'}`);
console.log(`territoires rendus a leur pays : ${merged.join(', ') || 'aucun'}`);
console.log(`noms ambigus : ${ambiguous.join(', ') || 'aucun'}`);
console.log(`pays sans nom francais : ${list.filter((c) => !c.fr).map((c) => c.name).join(', ') || 'aucun'}`);