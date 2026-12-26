// Photographed surfaces (client/assets/textures) for the walls and the ground. They arrive while the match loads and take the place
// of the drawn ones; without a connection the drawn ones simply stay. Colours are taken out of the photos: the map tints them.
import * as THREE from 'three';
import { TEXTURES } from '../../assets/manifest.js';
import { canvas, flipRows, joinLayers } from './textures.js';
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

/** One layer of the ground in twice the size, tiling as before. */
function doubled(src, S) {
  const N = S * 2, out = new Uint8Array(N * N * 4), m = S - 1;
  for (let y = 0; y < N; y++) {
    const y0 = ((y - 1) >> 1 & m) * S, y1 = (((y - 1) >> 1) + 1 & m) * S, v = y & 1 ? 1 : 3; // in quarters: 3 and 1 of the neighbours
    for (let x = 0; x < N; x++) {
      const x0 = (x - 1) >> 1 & m, x1 = ((x - 1) >> 1) + 1 & m, u = x & 1 ? 1 : 3, o = (y * N + x) * 4;
      const a = (y0 + x0) * 4, b = (y0 + x1) * 4, c = (y1 + x0) * 4, d = (y1 + x1) * 4;
      for (let k = 0; k < 4; k++) out[o + k] = ((src[a + k] * (4 - u) + src[b + k] * u) * (4 - v) + (src[c + k] * (4 - u) + src[d + k] * u) * v + 8) >> 4;
    }
  }
  return out;
}

/**
 * The same for the ground: details = {normal, info, tiles} from createGroundDetailMaps, the layers a, b, c, d in this order.
 * All layers of an array texture have one size, so they change together, once every photo is there or has failed.
 */
export async function photoGround(details, kind, gone) {
  const from = details.info.image.width, depth = details.info.image.depth, normals = [], infos = [], tiles = [];
  let failed = null;
  await Promise.all(Object.entries(GROUNDS[kind]).map(async ([layer, [photo, chroma, contrast]]) => {
    try {
      const [albedo, normal, arm] = await filesOf(photo), i = 'abcd'.indexOf(layer);
      await pause();
      if (gone()) return;
      const colour = neutral(pixels(albedo), [128, 128, 128], chroma, contrast), rough = pixels(arm).data;
      for (let k = 3; k < colour.data.length; k += 4) colour.data[k] = rough[k - 2]; // alpha = roughness
      infos[i] = flipRows(colour.data, S); normals[i] = flipRows(pixels(normal).data, S);
      tiles[i] = 1 / TEXTURES[photo].tile[0];
    } catch (e) { failed = e; }
  }));
  if (tiles.length && !gone()) {
    const done = [[details.normal, normals], [details.info, infos]];
    for (const [texture, layers] of done) for (let i = 0; i < depth; i++) if (!layers[i]) { // no photo of this one
      await pause();
      const bytes = from * from * 4;
      layers[i] = texture.image.data.subarray(i * bytes, (i + 1) * bytes);
      for (let s = from; s < S; s *= 2) layers[i] = doubled(layers[i], s);
    }
    await pause();
    if (gone()) return;
    for (const [texture, layers] of done) {
      texture.image = { data: joinLayers(layers), width: S, height: S, depth };
      texture.dispose(); // another size: a new one on the GPU
      texture.needsUpdate = true;
    }
    tiles.forEach((v, i) => { details.tiles[i].value = v; });
  }
  if (failed) throw failed;
}

/** Fetches what the kind of map needs ahead of time. */
export function prefetchPhotos() { for (const [name] of [...Object.values(WALLS), ...Object.values(GROUNDS).flatMap((g) => Object.values(g))]) filesOf(name).catch(() => {}); }
