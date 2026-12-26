// Direct3D (Chrome on Windows) gives a fragment shader 16 textures. The ground needs the most: count them where they are declared.
// What the driver really gets, for all programs, is measured by tools/gpu-limits.mjs in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const samplersIn = (file, from, to) => {
  const text = readFileSync(new URL(`../client/render/map/${file}`, import.meta.url), 'utf8'), part = text.slice(text.indexOf(from), text.indexOf(to));
  return [...part.matchAll(/uniform\s+(?:(?:high|medium|low)p\s+)?\w*sampler\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((name) => name.trim()));
};

test('the ground leaves room for the textures of three.js', () => {
  const own = samplersIn('ground.js', 'export function createGround(', 'export const WATER_NOISE'), fog = samplersIn('fog.js', 'const FRAG_PARS', 'export function patchHeightFog(');
  const three = ['map', 'envMap', 'dfgLUT', 'directionalShadowMap'];
  assert.ok(own.includes('uTypeMask') && own.includes('uNrm') && fog.includes('uLit'), 'the shaders are where this test looks for them');
  const all = [...own, ...fog, ...three];
  assert.ok(all.length <= 14, `${all.length} textures: ${all.join(', ')}`);
});
