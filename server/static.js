// Serves a directory from memory, compressed once at startup.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

export function loadStatic(dir) {
  const files = new Map();
  let names = [];
  try { names = readdirSync(dir, { recursive: true, withFileTypes: true }); } catch { /* not built yet */ }
  for (const f of names) {
    if (!f.isFile()) continue;
    const path = join(f.parentPath, f.name), body = readFileSync(path);
    const packed = gzipSync(body, { level: 9 });
    files.set('/' + relative(dir, path).split(sep).join('/'), {
      type: TYPES[extname(f.name)] ?? 'application/octet-stream',
      etag: createHash('sha256').update(body).digest('base64url').slice(0, 20),
      body, gzip: packed.length < body.length * 0.95 ? packed : null,
    });
  }
  if (files.has('/index.html')) files.set('/', files.get('/index.html'));

  return function serve(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    const file = files.get(req.url.split('?', 1)[0]);
    if (!file) {
      res.writeHead(files.size ? 404 : 503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(files.size ? 'Nenalezeno' : 'Client is not built, run: npm run build');
      return;
    }
    const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const etag = `"${file.etag}${gzip ? '-gz' : ''}"`;
    const headers = { 'Content-Type': file.type, ETag: etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
    if (req.headers['if-none-match']?.includes(etag)) { res.writeHead(304, headers).end(); return; }
    const body = gzip ? file.gzip : file.body;
    if (gzip) headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
