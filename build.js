// Bundles the client into dist/. The server serves dist/ from memory.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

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
});
cpSync('client/index.html', 'dist/index.html');
cpSync('client/style.css', 'dist/style.css');
console.log('Built dist/');
