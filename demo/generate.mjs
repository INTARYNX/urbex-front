// Injecte des logs fictifs dans Splunk via HEC.
//   node demo/generate.mjs            -> 7 jours d'historique
//   node demo/generate.mjs --live     -> puis un flux continu
import { readFileSync } from 'node:fs';
import { request as http } from 'node:http';
import { request as https } from 'node:https';

// Le fichier .env, sauf si le jeton est donné par l'environnement.
const env = process.env.SPLUNK_HEC_TOKEN ? process.env : Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/).filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const weighted = (pairs) => {
  let r = Math.random() * pairs.reduce((s, [, w]) => s + w, 0);
  return pairs.find(([, w]) => (r -= w) < 0)[0];
};
const int = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');

function web(t) {
  const d = new Date(t);
  const stamp = `${p2(d.getUTCDate())}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} +0000`;
  const uri = weighted([['/', 30], ['/produits', 22], ['/panier', 10], ['/api/search', 18], ['/api/login', 8], ['/static/app.js', 25], ['/admin', 2]]);
  const status = weighted([[200, 86], [304, 6], [404, 4], [403, 1], [500, 2], [503, 1]]);
  const ip = `10.${int(0, 3)}.${int(0, 20)}.${int(1, 254)}`;
  const agent = pick(['Mozilla/5.0 (Windows NT 10.0) Chrome/141.0', 'Mozilla/5.0 (Android 15) Chrome/141.0', 'Mozilla/5.0 (Macintosh) Safari/18.1', 'curl/8.9.1']);
  return {
    host: pick(['web-01', 'web-02', 'web-03']), source: '/var/log/nginx/access.log', sourcetype: 'access_combined',
    event: `${ip} - - [${stamp}] "${pick(['GET', 'GET', 'GET', 'POST'])} ${uri} HTTP/1.1" ${status} ${int(180, 48000)} "-" "${agent}"`,
  };
}

function app() {
  const service = pick(['paiement', 'catalogue', 'compte', 'notification']);
  const level = weighted([['INFO', 80], ['WARN', 13], ['ERROR', 7]]);
  const message = {
    INFO: ['requête traitée', 'tâche terminée', 'cache rafraîchi'],
    WARN: ['réponse lente', 'nouvelle tentative', 'file presque pleine'],
    ERROR: ['délai dépassé', 'connexion base refusée', 'exception non gérée'],
  }[level];
  const slow = level === 'INFO' ? 1 : 6;
  return {
    host: pick(['app-01', 'app-02']), source: `/var/log/app/${service}.log`, sourcetype: 'demo:app',
    event: { level, service, duration_ms: int(5, 250) * slow, user_id: `u${int(100, 180)}`, message: pick(message) },
  };
}

function auth(t) {
  const d = new Date(t);
  const host = pick(['bastion', 'db-01']);
  const ok = Math.random() < 0.7;
  const user = ok ? pick(['alice', 'bruno', 'chloe', 'deploy']) : pick(['root', 'admin', 'test', 'alice']);
  return {
    host, source: '/var/log/auth.log', sourcetype: 'linux_secure',
    event: `${MONTHS[d.getUTCMonth()]} ${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} ${host} sshd[${int(1000, 30000)}]: ${ok ? 'Accepted publickey' : 'Failed password'} for ${user} from ${ok ? `10.0.0.${int(2, 40)}` : `203.0.113.${int(1, 254)}`} port ${int(30000, 60000)} ssh2`,
  };
}

const make = (t) => ({ time: t / 1000, index: 'demo', ...weighted([[web, 65], [app, 28], [auth, 7]])(t) });

// Splunk local par défaut ; SPLUNK_HEC_URL vise un autre serveur (urbex : https://127.0.0.1:8188).
const HEC = new URL('/services/collector/event', process.env.SPLUNK_HEC_URL ?? 'https://localhost:8088');

function send(events) {
  const body = events.map((e) => JSON.stringify(e)).join('\n');
  return new Promise((resolve, reject) => {
    const req = (HEC.protocol === 'http:' ? http : https)(HEC, {
      method: 'POST',
      rejectUnauthorized: false, // certificat auto-signé du container local
      headers: { Authorization: `Splunk ${env.SPLUNK_HEC_TOKEN}`, 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => (res.statusCode === 200 ? resolve() : reject(new Error(`HEC ${res.statusCode} : ${text}`))));
    });
    req.on('error', reject);
    req.end(body);
  });
}

// Historique : 7 jours, plus dense le jour que la nuit.
const now = Date.now();
let batch = [];
let total = 0;
for (let t = now - 7 * 86400e3; t < now; t += 1000 * (4 + 24 * Math.random()) * (1.6 + Math.cos(((new Date(t).getHours() - 2) / 24) * 2 * Math.PI))) {
  batch.push(make(t));
  if (batch.length === 500) { await send(batch); total += batch.length; batch = []; }
}
if (batch.length) { await send(batch); total += batch.length; }
console.log(`${total} événements envoyés dans l'index "demo".`);

if (process.argv.includes('--live')) {
  console.log('Flux continu, Ctrl+C pour arrêter.');
  for (;;) {
    await new Promise((r) => setTimeout(r, 2000));
    await send(Array.from({ length: int(1, 8) }, () => make(Date.now())));
  }
}
