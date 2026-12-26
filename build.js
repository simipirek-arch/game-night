// Bundles the client into dist/, copies the assets next to it and compresses everything once, so the server does not have to.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { versionOf } from './server/static.js';
import { writePacks } from './server/pack.js';
import { MAPS } from './shared/defs.js';
import { buildMap } from './shared/maps/index.js';
import { CREDITS } from './client/assets/manifest.js';

/** Assets (relative to client/assets/) that nothing in the game loads; they are left out of dist/. */
const DROP = [
  'models/an_fox.glb', 'models/an_pig.glb', 'models/hatchet.glb', 'sounds/ui_confirm.mp3', 'sounds/ui_hover.mp3',
];

const PACK = new Set(['.html', '.js', '.css', '.json', '.svg', '.glb', '.hdr']);
const ASSET = /"((?:textures|hdri|models|sounds)\/[^"?]+)"/g;

/** Puts the content hash into every file name of the manifest, so the browser may keep the files for a year. */
const versions = {
  name: 'asset-versions',
  setup(b) {
    b.onLoad({ filter: /[\\/]assets[\\/]manifest\.js$/ }, ({ path }) => ({
      loader: 'js',
      contents: readFileSync(path, 'utf8').replace(ASSET, (_, file) => `"${file}?v=${versionOf(readFileSync(join(path, '..', file)))}"`),
    }));
  },
};

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['client/main.js'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  outfile: 'dist/main.js',
  plugins: [versions],
});
cpSync('client/index.html', 'dist/index.html');
cpSync('client/style.css', 'dist/style.css');
const dropped = new Set(DROP.map((file) => resolve('client/assets', file)));
cpSync('client/assets', 'dist/assets', { recursive: true, filter: (from) => !dropped.has(resolve(from)) && !from.endsWith('manifest.js') });
writeFileSync('dist/credits.html', creditsPage());
writePacks('dist/maps', Object.keys(MAPS), buildMap); // for the server

for (const name of readdirSync('dist', { recursive: true })) {
  const path = join('dist', name);
  if (!PACK.has(extname(path)) || !statSync(path).isFile()) continue;
  const body = readFileSync(path), packed = gzipSync(body, { level: 9 });
  if (packed.length < body.length * 0.9) writeFileSync(`${path}.gz`, packed);
}
console.log('Built dist/');

/** docs/CREDITS.md (headings, paragraphs, one table) and the manifest's Czech lines as a plain page. */
function creditsPage() {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/https?:\/\/[^\s|)&]+/g, (u) => `<a href="${u}" rel="noreferrer">${u}</a>`);
  const out = [];
  let table = false;
  for (const line of readFileSync('docs/CREDITS.md', 'utf8').split('\n')) {
    const row = line.startsWith('|');
    if (table && !row) { out.push('</table>'); table = false; }
    if (row) {
      if (/^\|[-| :]+\|$/.test(line)) continue;
      const tag = table ? 'td' : 'th';
      if (!table) { out.push('<table>'); table = true; }
      out.push(`<tr>${line.split('|').slice(1, -1).map((c) => `<${tag}>${inline(c.trim())}</${tag}>`).join('')}</tr>`);
    } else if (line.startsWith('#')) out.push(`<h2>${inline(line.replace(/^#+\s*/, ''))}</h2>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (table) out.push('</table>');
  return `<!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Autoři · Boyzzz Game Night</title>
<style>body{background:#1b130d;color:#f6e7c4;font:15px/1.45 system-ui,sans-serif;max-width:70rem;margin:2rem auto;padding:0 1rem}a{color:#ffd23f}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #4a3626;padding:.25rem .5rem;text-align:left;overflow-wrap:anywhere}</style></head>
<body><h1>Autoři</h1><p><a href="/">← Zpět do hry</a></p>${CREDITS.map((c) => `<p>${esc(c)}</p>`).join('')}
${out.join('\n')}
</body></html>
`;
}
