// Builds appserver/static/extensions/world.js: the outlines of countries, ready for the choropleth.
//   node tools/build-world.mjs        (from examples/urbex_viz)
// Source: world-atlas/countries-110m.json (Natural Earth, public domain; world-atlas, ISC licence).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(new URL('../../../web/package.json', import.meta.url));
const topo = require('world-atlas/countries-110m.json');

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Shortened names from Natural Earth that the region table does not recognize.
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
// Two territories Natural Earth draws apart and that have no ISO code: they are given back to their country.
const MERGE = { ncyprus: '196', somaliland: '706' };
// Common names that neither Natural Earth nor the region table give.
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

// Region table: a two-letter code -> its name, in both languages.
const regions = { en: new Intl.DisplayNames(['en'], { type: 'region' }), fr: new Intl.DisplayNames(['fr'], { type: 'region' }) };
// Two codes may carry the same name: keep the one ISO 3166-1 recognizes.
// Obsolete or reserved codes the region table confuses with the real ones: choose the right one.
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

// Outlines: the topojson encodes relative arcs, put them back in longitude and latitude.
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
// A ring that crosses the antimeridian (Russia, Fiji, Antarctica) is made continuous:
// the longitude then exceeds 180, and the part off the map is cut when drawing.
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
  // Two decimals: 0.01 degree, much less than a pixel at the scale of a dashboard.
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
    // The host country may come later in the file: merge at the end.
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
const source = `// File built by tools/build-world.mjs: do not edit it by hand.
// Outlines of countries, from Natural Earth 110m (public domain) through world-atlas (ISC licence).
// Each country: id (ISO 3166-1 numeric), a2 (ISO 3166-1 alpha-2), name (Natural Earth), en and fr
// (names from the region table), alt (other common names), rings (rings of [longitude, latitude],
// flattened; a ring that crosses the antimeridian exceeds 180).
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