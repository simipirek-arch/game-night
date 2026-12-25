// Serves the built client. Files are read on first request and kept in memory, so startup costs nothing on a slow
// host. build.js leaves a ".gz" copy next to everything worth compressing; other text is compressed once, on demand.
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip as gzipAsync } from 'node:zlib';

const gzip = promisify(gzipAsync);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.hdr': 'image/vnd.radiance', '.mp3': 'audio/mpeg',
};
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);
const FOREVER = 'public, max-age=31536000, immutable';

/** The version in an asset URL (?v=...); build.js writes the same into the manifest. */
export const versionOf = (body) => createHash('sha256').update(body).digest('base64url').slice(0, 10);

export function loadStatic(dir) {
  const paths = new Map(); // url -> file on disk; only what is listed here can ever be served
  let names = [];
  try { names = readdirSync(dir, { recursive: true, withFileTypes: true }); } catch { /* not built yet */ }
  for (const f of names) {
    if (!f.isFile()) continue;
    const path = join(f.parentPath, f.name);
    paths.set('/' + relative(dir, path).split(sep).join('/'), path);
  }
  const packed = new Set();
  for (const url of [...paths.keys()]) {
    if (url.endsWith('.gz') && paths.has(url.slice(0, -3))) { packed.add(url.slice(0, -3)); paths.delete(url); }
  }
  if (paths.has('/index.html')) paths.set('/', paths.get('/index.html'));
  if (paths.has('/credits.html')) { paths.set('/credits', paths.get('/credits.html')); if (packed.has('/credits.html')) packed.add('/credits'); }
  if (packed.has('/index.html')) packed.add('/');

  const cache = new Map(); // url -> Promise of {type, version, body, gzip}
  async function read(url) {
    const path = paths.get(url), ext = extname(path);
    const body = await readFile(path);
    let small = null;
    if (packed.has(url)) small = await readFile(`${path}.gz`);
    else if (TEXT.has(ext)) {
      const out = await gzip(body);
      if (out.length < body.length * 0.95) small = out;
    }
    return { type: TYPES[ext] ?? 'application/octet-stream', version: versionOf(body), body, gzip: small };
  }
  function load(url) {
    let file = cache.get(url);
    if (!file) {
      cache.set(url, file = read(url));
      file.catch(() => cache.delete(url));
    }
    return file;
  }

  async function answer(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    const at = req.url.indexOf('?'), url = at < 0 ? req.url : req.url.slice(0, at);
    if (!paths.has(url)) {
      res.writeHead(paths.size ? 404 : 503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(paths.size ? 'Nenalezeno' : 'Client is not built, run: npm run build');
      return;
    }
    const file = await load(url);
    const small = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const etag = `"${file.version}${small ? '-gz' : ''}"`;
    // Only the version that matches the content may be kept for a year.
    const pinned = at >= 0 && new URLSearchParams(req.url.slice(at)).get('v') === file.version;
    const headers = { 'Content-Type': file.type, ETag: etag, 'Cache-Control': pinned ? FOREVER : 'no-cache', Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
    if (req.headers['if-none-match']?.includes(etag)) { res.writeHead(304, headers).end(); return; }
    const body = small ? file.gzip : file.body;
    if (small) headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  return function serve(req, res) {
    answer(req, res).catch((e) => {
      console.error('static', req.url, e.message);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  };
}
