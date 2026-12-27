// Suit les logs des containers Podman en cours et les envoie dans l'index « podman ».
//   node collect/podman-logs.mjs [--since=168h] [--only=prefixe] [--keep-emails]
// Tourne sur le poste, ou dans un container (voir collect/Containerfile et start.ps1 -Collect).
// Les adresses e-mail sont masquées avant l'envoi, sauf avec --keep-emails.
// La position atteinte est mémorisée dans collect/.state.json : pas de doublon après un redémarrage.
import { execFile, spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { createInterface } from 'node:readline';
import { promisify, stripVTControlCharacters } from 'node:util';

// Dans le container les secrets viennent de l'environnement, sur le poste du fichier .env.
const env = process.env.SPLUNK_HEC_TOKEN ? process.env : Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/).filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const PODMAN = process.env.PODMAN ?? 'podman';
const SPLUNK_HOST = process.env.SPLUNK_HOST ?? 'localhost';
// Adresses complètes, pour un serveur qui n'est pas sur les ports de Splunk (urbex : un seul port, en http).
const HEC_URL = process.env.SPLUNK_HEC_URL ?? `https://${SPLUNK_HOST}:8088`;
const MGMT_URL = process.env.SPLUNK_URL ?? `https://${SPLUNK_HOST}:8089`;
const KEEP_EMAILS = process.argv.includes('--keep-emails');
const mask = (text) => (KEEP_EMAILS ? text : text.replace(/[\w.+-]+(@|%40)[\w-]+(\.[\w-]+)+/g, '<email>'));
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SINCE = arg('since', '168h');
const ONLY = arg('only', process.env.ONLY ?? '');
const IGNORED = new Set(['splunk-local', 'urbex-front', 'urbex-collector']);
const STATE = process.env.STATE_FILE ?? new URL('.state.json', import.meta.url);

let state = {};
try { state = JSON.parse(readFileSync(STATE, 'utf8')); } catch { /* premier lancement */ }

function post(base, path, body, headers) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const req = (url.protocol === 'http:' ? http : https)(url, {
      method: 'POST',
      rejectUnauthorized: false, // certificat auto-signé du container local
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

// Crée l'index et déclare « severity » comme champ indexé (409 : déjà fait).
async function provision() {
  const headers = {
    Authorization: `Basic ${Buffer.from(`admin:${env.SPLUNK_PASSWORD}`).toString('base64')}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  for (const [path, body] of [
    ['/services/data/indexes', 'name=podman'],
    ['/servicesNS/nobody/search/configs/conf-fields', 'name=severity&INDEXED=true'],
  ]) {
    const { status, text } = await post(MGMT_URL, path, body, headers);
    if (status >= 300 && status !== 409) throw new Error(`Splunk ${status} sur ${path} : ${text}`);
  }
}

function severity(text) {
  if (text.startsWith('{')) {
    try {
      const { level, status } = JSON.parse(text);
      if (level) return /err|fatal|panic/i.test(level) ? 'error' : /warn/i.test(level) ? 'warning' : 'info';
      if (status) return status >= 500 ? 'error' : status >= 400 ? 'warning' : 'info';
    } catch { /* pas du JSON */ }
  }
  if (/\b(ERROR|FATAL|PANIC)\b|level=(error|fatal)/.test(text)) return 'error';
  return /\bWARN(ING)?\b|level=warn/.test(text) ? 'warning' : 'info';
}

/** Nanosecondes depuis 1970, pour comparer les horodatages de Podman sans perte. */
function nanos(stamp) {
  const [, date, fraction = '', zone] = stamp.match(/^([^.Z+]+?)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/);
  return BigInt(Date.parse(date + zone)) * 1000000n + BigInt(fraction.padEnd(9, '0').slice(0, 9));
}

const queue = [];
let sent = 0;

function follow(name, done) {
  const positions = (state[name] ??= {});
  const oldest = Object.values(positions).sort((a, b) => (nanos(a) < nanos(b) ? -1 : 1))[0];
  const child = spawn(PODMAN, ['logs', '-f', '--timestamps', '--since', oldest ?? SINCE, name]);
  for (const stream of ['stdout', 'stderr']) {
    let pending = null;
    let timer;
    const flush = () => {
      clearTimeout(timer);
      if (pending?.text.trim()) queue.push(pending);
      pending = null;
    };
    createInterface({ input: child[stream] }).on('line', (line) => {
      const match = line.match(/^(\d{4}-\d\d-\d\dT\S+) ?(.*)$/);
      if (!match) return;
      const [, stamp, raw] = match;
      if (positions[stream] && nanos(stamp) <= nanos(positions[stream])) return;
      const text = mask(stripVTControlCharacters(raw));
      // Une ligne vide ou en retrait prolonge l'entrée précédente, sauf si elle porte son propre horodatage.
      if (pending && /^(\s|$)/.test(text) && !/^\s*\d{4}-\d\d-\d\dT/.test(text) && pending.text.length < 9000) {
        pending.text += `\n${text}`;
        pending.stamp = stamp;
      } else {
        flush();
        pending = { name, stream, stamp, time: Date.parse(stamp) / 1000, text };
      }
      clearTimeout(timer);
      timer = setTimeout(flush, 1000);
    }).on('close', flush);
  }
  child.on('close', done);
}

const running = new Set();
async function discover() {
  const { stdout } = await promisify(execFile)(PODMAN, ['ps', '--format', 'json']);
  for (const { Names: [name] } of JSON.parse(stdout)) {
    if (running.has(name) || IGNORED.has(name) || !name.startsWith(ONLY)) continue;
    running.add(name);
    console.log(`Suivi de ${name}`);
    follow(name, () => running.delete(name));
  }
}

async function ship() {
  for (;;) {
    if (!queue.length) {
      await new Promise((r) => setTimeout(r, 500));
      continue;
    }
    const batch = queue.slice(0, 500);
    const body = batch.map((e) => JSON.stringify({
      time: e.time, host: e.name, source: e.stream, sourcetype: 'podman:log', index: 'podman',
      event: e.text.trimEnd(), fields: { severity: severity(e.text) },
    })).join('\n');
    try {
      const { status, text } = await post(HEC_URL, '/services/collector/event', body, { Authorization: `Splunk ${env.SPLUNK_HEC_TOKEN}` });
      if (status !== 200) throw new Error(`HEC ${status} : ${text}`);
    } catch (error) {
      console.error(`Envoi en échec, nouvel essai dans 5 s : ${error.message}`);
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    queue.splice(0, batch.length);
    for (const e of batch) state[e.name][e.stream] = e.stamp;
    writeFileSync(STATE, JSON.stringify(state));
    sent += batch.length;
    if (!queue.length) console.log(`${sent} événements envoyés`);
  }
}

// Splunk peut mettre quelques minutes à répondre après un démarrage.
for (;;) {
  try {
    await provision();
    break;
  } catch (error) {
    console.error(`Splunk indisponible, nouvel essai dans 10 s : ${error.message}`);
    await new Promise((r) => setTimeout(r, 10000));
  }
}
await discover();
setInterval(() => discover().catch((e) => console.error(e.message)), 15000);
ship();
