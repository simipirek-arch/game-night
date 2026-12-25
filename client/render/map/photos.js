// Photographed surfaces (client/assets/textures) for the walls and the ground. They arrive while the match loads and take the place
// of the drawn ones; without a connection the drawn ones simply stay. Colours are taken out of the photos: the map tints them.
import * as THREE from 'three';
import { TEXTURES } from '../../assets/manifest.js';
import { canvas } from './textures.js';
import { SCALE } from './mesh.js';

/** material of the merged props -> photo, how much of its own colours stays, contrast, strength of the relief */
const WALLS = {
  brick: ['brick', 0.45, 0.9, 1.1], wood: ['planks', 0.5, 0.95, 1.1], stone: ['stone_blocks', 0.55, 1, 1.1],
  plaster: ['plaster', 0.4, 1.1, 0.8], concrete: ['concrete', 0.4, 1.3, 0.9], roof: ['roof_tiles', 0.35, 0.75, 1.1],
};
/** layers of the ground shader per kind of map: a, b, c, d */
const GROUNDS = {
  city: { a: ['asphalt', 0.3, 0.9], b: ['cobble', 0.8, 0.95], c: ['snow', 0.2, 0.45] },
  snow: { b: ['cobble', 0.8, 0.95], c: ['snow', 0.2, 0.45] },
  green: { a: ['mud', 0.7, 1], b: ['cobble_mossy', 0.9, 0.95], d: ['grass', 0.75, 1.1] },
};

const images = new Map(); // file -> promise of a decoded image, shared by all matches
function image(file) {
  let p = images.get(file);
  if (!p) {
    p = fetch(`assets/${file}`).then((r) => { if (!r.ok) throw new Error(`${r.status} ${file}`); return r.blob(); }).then((b) => createImageBitmap(b));
    p.catch(() => images.delete(file));
    images.set(file, p);
  }
  return p;
}
const filesOf = (name) => { const { albedo, normal, arm } = TEXTURES[name].files; return Promise.all([image(albedo), image(normal), image(arm)]); };

const S = 512;
const pixels = (img) => { const [, g] = canvas(S, S, true); g.drawImage(img, 0, 0, S, S); return g.getImageData(0, 0, S, S); };

/** Brings the photo to the average colour `to` (sRGB bytes), keeps `chroma` of its hues and changes the contrast. */
function neutral(im, to, chroma, contrast) {
  const d = im.data, sum = [0, 0, 0], n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
  const mean = sum.map((v) => v / n);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / mean[0], g = d[i + 1] / mean[1], b = d[i + 2] / mean[2], l = r * 0.3 + g * 0.59 + b * 0.11;
    d[i] = to[0] * (1 + (l + (r - l) * chroma - 1) * contrast);
    d[i + 1] = to[1] * (1 + (l + (g - l) * chroma - 1) * contrast);
    d[i + 2] = to[2] * (1 + (l + (b - l) * chroma - 1) * contrast);
  }
  return im;
}
function averageOf(c) {
  const [, g] = canvas(16, 16, true);
  g.drawImage(c, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data, s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 256;
  return s;
}
/** im = ImageData; textures drawn by hand are either canvases or raw data, and each keeps its kind. */
function put(texture, im, repeat) {
  texture.image = texture.isDataTexture ? { data: new Uint8Array(im.data.buffer), width: im.width, height: im.height } : toCanvas(im);
  if (repeat) texture.repeat.set(repeat[0], repeat[1]);
  texture.dispose(); // another size: a new one on the GPU
  texture.needsUpdate = true;
}
const toCanvas = (im) => { const [c, g] = canvas(S); g.putImageData(im, 0, 0); return c; };
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Swaps the textures of the materials in `mats` (from createMaterials). gone() = the map was left meanwhile. */
export async function photoWalls(mats, gone) {
  await Promise.all(Object.entries(WALLS).filter(([name]) => mats[name]).map(async ([name, [photo, chroma, contrast, relief]]) => {
    const [albedo, normal, arm] = await filesOf(photo);
    await pause();
    if (gone()) return;
    const m = mats[name], [tx, tz] = TEXTURES[photo].tile, repeat = [SCALE[name] / tx, SCALE[name] / tz];
    put(m.map, neutral(pixels(albedo), averageOf(m.map.image), chroma, contrast), repeat);
    put(m.normalMap, pixels(normal), repeat);
    put(m.roughnessMap, pixels(arm), repeat);
    m.normalScale.setScalar(relief);
    m.roughness = 1;
  }));
}

/** The same for the layers of the ground: details = {a, b, c, d}, each {normal, info, tile: {value}} from createGroundDetailMaps. */
export async function photoGround(details, kind, gone) {
  await Promise.all(Object.entries(GROUNDS[kind]).map(async ([layer, [photo, chroma, contrast]]) => {
    const [albedo, normal, arm] = await filesOf(photo);
    await pause();
    if (gone()) return;
    const colour = neutral(pixels(albedo), [128, 128, 128], chroma, contrast), rough = pixels(arm).data, t = details[layer];
    for (let i = 3; i < colour.data.length; i += 4) colour.data[i] = rough[i - 2]; // alpha = roughness
    put(t.normal, pixels(normal));
    put(t.info, colour);
    t.tile.value = 1 / TEXTURES[photo].tile[0];
  }));
}

/** Fetches what the kind of map needs ahead of time. */
export function prefetchPhotos() { for (const [name] of [...Object.values(WALLS), ...Object.values(GROUNDS).flatMap((g) => Object.values(g))]) filesOf(name).catch(() => {}); }
