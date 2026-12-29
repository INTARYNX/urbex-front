// Petit serveur statique pour l'apercu des visualisations, sans installer l'application.
//   node tools/serve.mjs [port]      puis ouvrir http://127.0.0.1:5199/examples/urbex_viz/tools/apercu.html
import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const port = Number(process.argv[2]) || 5199;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__index.json') {
      const dir = path.join(root, 'examples/urbex_viz/appserver/static/extensions');
      const fixtures = path.join(root, 'examples/urbex_viz/tools/fixtures');
      const names = (await readdir(dir)).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')).sort();
      const known = new Set((await readdir(fixtures)).map((f) => f.replace(/\.mjs$/, '')));
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ extensions: names.map((name) => ({ name, fixture: known.has(name) })) }));
    }
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      return res.end();
    }
    const info = await stat(file);
    if (info.isDirectory()) {
      res.writeHead(302, { location: `${url.pathname.replace(/\/?$/, '/')}index.html` });
      return res.end();
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    return res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('introuvable');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Apercu : http://127.0.0.1:${port}/examples/urbex_viz/tools/apercu.html`);
});