// Serves dist/ the way vercel.json does (cleanUrls + fallback to app.html), to check the
// prerendered build locally:  npm run build && npm run serve:dist  →  http://localhost:4173
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const file = (p) => { const f = normalize(join(ROOT, p)); return f.startsWith(ROOT) && existsSync(f) && statSync(f).isFile() ? f : null; };

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '') || '/';
  const hit = (path === '/' ? file('index.html') : file(path) ?? file(`${path}.html`)) ?? file('app.html');
  res.writeHead(200, { 'Content-Type': TYPES[extname(hit)] ?? 'application/octet-stream' });
  res.end(readFileSync(hit));
}).listen(4173, () => console.log('Serving dist/ at http://localhost:4173'));
