// Do all shaders fit into a real graphics card? Chrome on Windows (Direct3D 11) gives a shader 16 textures, the software renderer of
// a test machine 32: too many show only at the players', as things that are not drawn. This loads the maps in a browser, draws the
// world, people, guns, effects and the post-processing and counts what every program that was linked uses.
//   node tools/gpu-limits.mjs [maps] [qualities] [--break=<text>]     e.g. city,bay high   needs `npm run build` and Playwright
// (installed anywhere: PLAYWRIGHT=/path/to/node_modules/playwright). --break makes all fragment shaders with that text fail to
// compile, to see the plain materials of client/render/map/plain.js at work. Not a part of `node --test`.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { build } from 'esbuild';

const LIMITS = { fragmentTextures: 16, vertexTextures: 16, allTextures: 32, fragmentVectors: 1024, vertexVectors: 1024, varyings: 30, attributes: 16 };
const ROOT = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2), plainArgs = args.filter((a) => !a.startsWith('--'));
const MAPS = (plainArgs[0] ?? 'city,jungle,mountains,dogpark,bay').split(','), QUALITIES = (plainArgs[1] ?? 'low,medium,high,ultra').split(',');
const BREAK = args.find((a) => a.startsWith('--break='))?.slice(8) ?? '';

const PAGE = `
import * as THREE from 'three';
import { buildMap } from './shared/maps/index.js';
import { WEAPON_IDS } from './shared/defs.js';
import { createRenderer } from './client/game/renderer.js';
import { addEnvLight } from './client/game/envLight.js';
import { createMapView } from './client/render/mapView.js';
import { createFx } from './client/render/fx.js';
import { createHappeningView } from './client/render/happenings.js';
import { createGadgetView } from './client/render/gadgets.js';
import { preload } from './client/render/models/preload.js';
import { createViewModel } from './client/render/models/view/viewModel.js';

window.run = async (id, quality) => {
  const R = createRenderer(document.querySelector('canvas')); R.setQuality(quality);
  const map = buildMap(id), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 1200);
  const view = await createMapView(map, scene, { quality });
  await addEnvLight(R.gl, scene, view, id); await view.ready;
  scene.add(camera);
  const endWarm = R.beginWarm(); await preload(R.gl, scene, camera); endWarm();
  if (map.gadgets?.length) createGadgetView(scene, map.gadgets, map.heightAt);
  const fx = createFx(scene, camera); createHappeningView(scene, map, fx); scene.getObjectByName('happenings').traverse((o) => { o.visible = true; o.frustumCulled = false; });
  const hands = createViewModel(); camera.add(hands.group);
  const p = new THREE.Vector3(0, map.heightAt(0, 0) + 1.6, 0), q = p.clone().add(new THREE.Vector3(3, 0, -6)), up = new THREE.Vector3(0, 1, 0);
  let time = 1;
  const frame = (yaw) => { camera.position.copy(p); camera.rotation.set(-0.25, yaw, 0, 'YXZ'); scene.updateMatrixWorld(); view.update(0.016, camera, time += 0.016); fx.update(0.016); hands.update({ dt: 0.016 }); R.render(scene, camera, 0.016); };
  for (const f of [() => fx.tracer(p, q), () => fx.beam(p, q), () => fx.muzzle(q, up), () => fx.impact(q, up, 'stone'), () => fx.shell(q, up), () => fx.sparks(q, up), () => fx.blood(q), () => fx.feathers(q), () => fx.slash(p, q),
    () => fx.smoke(q), () => fx.dust(q), () => fx.splash(q), () => fx.ring(q, 2), () => fx.trail('x', q), () => fx.explosion(q, 4)]) f();
  view.setEvent('fog');
  WEAPON_IDS.forEach((weapon, i) => { hands.setWeapon(weapon); frame(i * 0.7); });
  for (const kind of ['storm', 'night']) { view.setWeather({ kind, t: 1, vision: 1 }); view.flash(1); frame(2); frame(4); }
  R.setFx({ hurt: 1, low: 1, scope: 1 }); // whatever of it exists
  const meadow = map.half * 0.5;
  for (let i = 0; i < 6; i++) { p.set(Math.cos(i) * meadow, 0, Math.sin(i) * meadow); p.y = map.heightAt(p.x, p.z) + 1.6; frame(i); }
  const names = new Map(R.gl.info.programs.map((x) => [x.program, x.cacheKey.split(',').pop().slice(-40)]));
  let plain = 0; scene.traverse((o) => { if (o.material?.userData?.plain) plain++; });
  return { programs: measure(names), plain };
};

/** The text of a shader after #if and #define, without comments. */
function resolve(text) {
  const known = new Map([['GL_ES', '1'], ['__VERSION__', '300'], ['GL_FRAGMENT_PRECISION_HIGH', '1']]), on = [], out = [];
  const value = (e, depth = 0) => e.replace(/defined\\s*\\(?\\s*(\\w+)\\s*\\)?/g, (_, n) => +known.has(n)).replace(/\\b[A-Za-z_]\\w*/g, (n) => (known.has(n) && depth < 8 ? '(' + value(known.get(n) || '0', depth + 1) + ')' : '0'));
  const test = (e) => !!new Function('return ' + value(e))();
  for (const line of text.replace(/\\/\\*[^]*?\\*\\//g, '').replace(/\\/\\/.*/g, '').split('\\n')) {
    const m = /^\\s*#\\s*(\\w+)\\s*(.*)/.exec(line), live = on.every((s) => s === 1);
    if (!m) { if (live) out.push(line); continue; }
    const [, word, rest] = m, outer = on.slice(0, -1).every((s) => s === 1), top = on.length - 1;
    if (word === 'ifdef' || word === 'ifndef') on.push(live && known.has(rest.trim()) === (word === 'ifdef') ? 1 : 0); // 1 = this branch, 0 = none yet, 2 = had one
    else if (word === 'if') on.push(live && test(rest) ? 1 : 0);
    else if (word === 'elif') on[top] = on[top] ? 2 : outer && test(rest) ? 1 : 0;
    else if (word === 'else') on[top] = on[top] ? 2 : 1;
    else if (word === 'endif') on.pop();
    else if (live && word === 'define') { const d = /^(\\w+)(\\(.*?\\))?\\s*(.*)/.exec(rest); known.set(d[1], d[2] ? '0' : d[3]); if (!/^(varying|attribute|texture2D)$/.test(d[1])) out.push(' ' + d[3]); } // a uniform may be used in a macro
    else if (live && word === 'undef') known.delete(rest.trim());
  }
  return out.join('\\n');
}
function measure(names) {
  const { gl, programs } = window.linked, rows = [];
  const rowsOf = (type) => ({ [gl.FLOAT_MAT4]: 4, [gl.FLOAT_MAT3]: 3, [gl.FLOAT_MAT2]: 2 })[type] ?? 1;
  const samplers = new Set(['', '_ARRAY', '_CUBE', '_3D', '_SHADOW'].flatMap((k) => ({ '': ['SAMPLER_2D', 'INT_SAMPLER_2D', 'UNSIGNED_INT_SAMPLER_2D'], _ARRAY: ['SAMPLER_2D_ARRAY', 'INT_SAMPLER_2D_ARRAY', 'UNSIGNED_INT_SAMPLER_2D_ARRAY', 'SAMPLER_2D_ARRAY_SHADOW'], _CUBE: ['SAMPLER_CUBE', 'SAMPLER_CUBE_SHADOW'], _3D: ['SAMPLER_3D'], _SHADOW: ['SAMPLER_2D_SHADOW'] })[k].map((n) => gl[n])));
  for (const [program, [vertex, fragment]] of programs) {
    const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
    const name = (names.get(program) || '') + ' ' + (/#define SHADER_NAME (.*)/.exec(fragment)?.[1] ?? '') + ' ' + (/#define SHADER_TYPE (.*)/.exec(fragment)?.[1] ?? '');
    if (!linked) { rows.push({ name, linked }); continue; }
    const stages = [resolve(vertex), resolve(fragment)], count = { fragmentTextures: 0, vertexTextures: 0, fragmentVectors: 0, vertexVectors: 0 };
    for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const u = gl.getActiveUniform(program, i), used = new RegExp('\\\\b' + u.name.split(/[.[]/)[0] + '\\\\b', 'g');
      stages.forEach((text, s) => { if ((text.match(used)?.length ?? 0) < 2) return; const stage = s ? 'fragment' : 'vertex'; if (samplers.has(u.type)) count[stage + 'Textures'] += u.size; else count[stage + 'Vectors'] += rowsOf(u.type) * u.size; }); // the declaration and a use
    }
    let varyings = 0;
    for (const m of stages[1].matchAll(/(?:^|[;}])\\s*(?:(?:flat|smooth|centroid|highp|mediump|lowp)\\s+)*(?:varying|in)\\s+((?:(?:highp|mediump|lowp)\\s+)?\\w+)\\s+([^;(){}]+)(?=;)/g)) for (const v of m[2].split(',')) varyings += (+/mat(\\d)/.exec(m[1])?.[1] || 1) * (+/\\[\\s*(\\d+)/.exec(v)?.[1] || 1);
    rows.push({ name, linked, ...count, allTextures: count.fragmentTextures + count.vertexTextures, varyings, attributes: gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES) });
  }
  return rows;
}`;

/** Before the page: remembers every program with its sources, also those that three.js throws away again. */
const spy = (broken) => {
  const P = WebGL2RenderingContext.prototype, { linkProgram, attachShader, shaderSource, getParameter } = P, sources = new WeakMap(), shaders = new WeakMap();
  P.shaderSource = function (shader, text) { sources.set(shader, text); return shaderSource.call(this, shader, broken && text.includes(broken) && text.includes('pc_fragColor') ? `${text}\n#error broken on purpose` : text); };
  P.attachShader = function (program, shader) { const pair = shaders.get(program) ?? []; pair[this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER ? 1 : 0] = sources.get(shader); shaders.set(program, pair); return attachShader.call(this, program, shader); };
  P.linkProgram = function (program) { (window.linked ??= { gl: this, programs: new Map() }).programs.set(program, shaders.get(program)); return linkProgram.call(this, program); };
  P.deleteProgram = () => {};
  P.getParameter = function (what) { return what === this.MAX_TEXTURE_IMAGE_UNITS || what === this.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 16 : getParameter.call(this, what); };
};

async function playwright() {
  try { return createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright'); } catch (e) { console.error(`Playwright is missing (${e.code}): set PLAYWRIGHT=/path/to/node_modules/playwright`); process.exit(2); }
}
const { chromium } = await playwright();
const bundle = await build({ stdin: { contents: PAGE, resolveDir: ROOT }, bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'error' });
const server = http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/') { res.setHeader('content-type', 'text/html'); res.end('<canvas style="width:320px;height:180px"></canvas><script type="module" src="/page.js"></script>'); return; }
  if (path === '/page.js') { res.setHeader('content-type', 'text/javascript'); res.end(bundle.outputFiles[0].contents); return; }
  try { res.end(await readFile(join(ROOT, 'dist', path))); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch(), worst = new Map();
let bad = 0;

async function check(map, quality) {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), said = new Set();
  page.on('pageerror', (e) => said.add(e.stack ?? String(e)));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) said.add(m.text()); });
  await page.addInitScript(spy, BREAK);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.run);
  const { programs, plain } = await page.evaluate(([m, q]) => window.run(m, q), [map, quality]);
  await page.close();
  const most = {}, over = [];
  for (const p of programs) {
    if (!p.linked) over.push(`does not link: ${p.name}`);
    for (const [key, limit] of Object.entries(LIMITS)) {
      if (!(p[key] <= (most[key]?.[0] ?? -1))) most[key] = [p[key] ?? 0, p.name];
      if (p[key] > limit) over.push(`${key} ${p[key]} > ${limit}: ${p.name}`);
    }
    if (p.linked && !((worst.get(p.name)?.fragmentTextures ?? -1) >= p.fragmentTextures)) worst.set(p.name, p);
  }
  if (said.size || over.length) bad++;
  console.log(`${map} ${quality}: ${programs.length} programs, most ${Object.entries(most).map(([k, [n]]) => `${k} ${n}`).join(', ')}${plain ? `, ${plain} meshes with a plain material` : ''}`);
  for (const line of new Set([...over, ...said])) console.log(`  ! ${line.slice(0, 400)}`);
}
const todo = MAPS.flatMap((m) => QUALITIES.map((q) => [m, q]));
await Promise.all([0, 1].map(async () => { for (let next; (next = todo.shift());) await check(...next).catch((e) => { bad++; console.log(`  ! ${next.join(' ')}: ${e.message.slice(0, 600)}`); }); }));
console.log('\nmost textures (fragment + vertex), uniform vectors, varyings:');
for (const p of [...worst.values()].sort((a, b) => b.fragmentTextures - a.fragmentTextures).slice(0, 14)) console.log(`  ${p.fragmentTextures} + ${p.vertexTextures}, ${p.fragmentVectors}, ${p.varyings}  ${p.name}`);
console.log(bad ? `\n${bad} of ${MAPS.length * QUALITIES.length} NOT ok` : '\nall ok');
await browser.close(); server.close();
process.exitCode = bad ? 1 : 0;
