import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { loadStatic, versionOf } from '../server/static.js';

const root = mkdtempSync(join(tmpdir(), 'static-')), dir = join(root, 'dist');
const script = 'console.log("kachna");\n'.repeat(200), model = Buffer.alloc(4000, 7), sound = Buffer.from([0xff, 0xfb, 1, 2, 3]);
mkdirSync(join(dir, 'assets', 'models'), { recursive: true });
writeFileSync(join(root, 'secret.txt'), 'secret');
writeFileSync(join(dir, 'index.html'), '<!doctype html>');
writeFileSync(join(dir, 'credits.html'), '<h1>Autoři</h1>');
writeFileSync(join(dir, 'main.js'), script);
writeFileSync(join(dir, 'assets', 'models', 'a.glb'), model);
writeFileSync(join(dir, 'assets', 'models', 'a.glb.gz'), gzipSync(model));
for (const name of ['b.mp3', 'c.webp', 'd.hdr']) writeFileSync(join(dir, 'assets', name), sound);

const server = createServer(loadStatic(dir));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
test.after(() => { server.close(); rmSync(root, { recursive: true, force: true }); });

/** A raw request: fetch() would normalize the path and unpack the body. */
const get = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
  request({ port: server.address().port, host: '127.0.0.1', path, method, headers }, (res) => {
    const parts = [];
    res.on('data', (d) => parts.push(d));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
  }).on('error', reject).end();
});

test('index and credits are served without long caching', async () => {
  for (const path of ['/', '/index.html', '/?room=ABCDE', '/credits']) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.match(r.headers['content-type'], /text\/html/);
    assert.equal(r.headers['cache-control'], 'no-cache');
  }
});

test('asset types, and a matching version is kept for a year', async () => {
  for (const [path, type] of [['/assets/models/a.glb', 'model/gltf-binary'], ['/assets/b.mp3', 'audio/mpeg'], ['/assets/c.webp', 'image/webp'], ['/assets/d.hdr', 'image/vnd.radiance']]) {
    const plain = await get(path);
    assert.equal(plain.status, 200);
    assert.equal(plain.headers['content-type'], type);
    assert.equal(plain.headers['cache-control'], 'no-cache');
    const pinned = await get(`${path}?v=${versionOf(plain.body)}`);
    assert.equal(pinned.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal((await get(`${path}?v=stale`)).headers['cache-control'], 'no-cache');
  }
});

test('compression: prepared copy, on demand for text, never for compressed formats', async () => {
  const headers = { 'accept-encoding': 'gzip, br' };
  const glb = await get('/assets/models/a.glb', headers);
  assert.equal(glb.headers['content-encoding'], 'gzip');
  assert.deepEqual(gunzipSync(glb.body), model);
  assert.equal(Number(glb.headers['content-length']), glb.body.length);
  assert.equal(gunzipSync((await get('/main.js', headers)).body).toString(), script);
  assert.equal((await get('/assets/b.mp3', headers)).headers['content-encoding'], undefined);
  assert.equal((await get('/main.js')).headers['content-encoding'], undefined);
  assert.equal((await get('/assets/models/a.glb.gz')).status, 404);
});

test('ETag, HEAD and other methods', async () => {
  const first = await get('/main.js');
  assert.equal((await get('/main.js', { 'if-none-match': first.headers.etag })).status, 304);
  const head = await get('/main.js', {}, 'HEAD');
  assert.equal(head.body.length, 0);
  assert.equal(Number(head.headers['content-length']), script.length);
  assert.equal((await get('/main.js', {}, 'POST')).status, 405);
});

test('nothing outside the directory can be read', async () => {
  for (const path of ['/../secret.txt', '/assets/../../secret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt', '//secret.txt', '/assets', '/nothing.png']) {
    const r = await get(path);
    assert.equal(r.status, 404, path);
    assert.ok(!r.body.includes('secret'), path);
  }
});
