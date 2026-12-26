// Cosmetics catalog, triangle/draw-call budgets, per-species fit, sharing, LOD culling and lifecycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const nothing = () => new Proxy({}, {
  get: (_, k) => (
    k === 'createImageData' || k === 'getImageData'
      ? (w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) })
      : k === 'measureText' ? () => ({ width: 1 })
      : /^create.*Gradient$/.test(String(k)) ? () => ({ addColorStop() {} })
      : () => {}
  ),
  set: () => true,
});
globalThis.document ??= { createElement: () => ({ getContext: nothing, width: 0, height: 0 }) };

const at = '../client/render/models/';
const { ANIMALS } = await import('../shared/defs.js');
const { LIVE } = await import(`${at}actor.js`);
const { BUILD } = await import(`${at}animals.js`);
const { createAnimal } = await import(`${at}animalActor.js`);
const { createHunter } = await import(`${at}hunter.js`);
const { BODY_LODS } = await import(`${at}lod.js`);
const materials = await import(`${at}materials.js`);
const { COSMETICS, attachCosmetic, cosmeticsFor } = await import(`${at}cosmetics.js`);

const SPECIES = Object.keys(ANIMALS);
const HEAD_SIZE = { hunter: 0.31, duck: 0.21, rabbit: 0.21, wolf: 0.26, boar: 0.40, bear: 0.49 };
const SLOT_LIMITS = {
  head: { dist: 2.2, minRatio: 0.5, maxRatio: 2.8 },
  eyes: { dist: 1.3, minRatio: 0.5, maxRatio: 2.2 },
  neck: { dist: 2.1, minRatio: 0.6, maxRatio: 3.1 },
  back: { dist: 2.6, minRatio: 1.2, maxRatio: 3.5 },
  body: { dist: 1.5, minRatio: 1.0, maxRatio: 2.8 },
};

function meshesOf(group) {
  const out = [];
  group.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}

function triCount(group) {
  let tris = 0;
  for (const m of meshesOf(group)) {
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
  return tris;
}

function assertNoNaN(group, label) {
  for (const m of meshesOf(group)) {
    const g = m.geometry;
    for (const [name, attr] of Object.entries(g.attributes)) {
      const arr = attr.array;
      for (let i = 0; i < arr.length; i++) {
        assert.ok(Number.isFinite(arr[i]), `${label}: non-finite ${name}[${i}] = ${arr[i]}`);
      }
    }
    if (g.index) {
      const maxV = g.attributes.position.count;
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        assert.ok(Number.isInteger(idx[i]) && idx[i] >= 0 && idx[i] < maxV, `${label}: bad index ${idx[i]}`);
      }
    }
  }
}

test('catalog has 24 unique ids and Czech names and covers all playable kinds', () => {
  assert.equal(COSMETICS.length, 24);
  assert.deepEqual(SPECIES.slice().sort(), Object.keys(BUILD).sort());
  const ids = new Set(), names = new Set();
  const validFor = new Set(['hunter', 'animal', 'both']);
  const validSlot = new Set(['head', 'eyes', 'neck', 'back', 'body']);
  for (const item of COSMETICS) {
    assert.ok(typeof item.id === 'string' && item.id.length > 0);
    assert.ok(typeof item.name === 'string' && item.name.length > 0);
    assert.ok(!ids.has(item.id), `duplicate id ${item.id}`);
    assert.ok(!names.has(item.name), `duplicate name ${item.name}`);
    ids.add(item.id);
    names.add(item.name);
    assert.ok(validFor.has(item.for), `bad for ${item.for}`);
    assert.ok(validSlot.has(item.slot), `bad slot ${item.slot}`);
    assert.equal(typeof item.build, 'function');
  }
  assert.ok([...names].some((n) => /[áčďéěíňóřšťúůýž]/i.test(n)), 'Czech diacritics expected');
  const forHunter = cosmeticsFor('hunter');
  const forAnimal = cosmeticsFor('animal');
  assert.ok(forHunter.length > 0 && forHunter.every((c) => c.for === 'hunter' || c.for === 'both'));
  assert.ok(forAnimal.length > 0 && forAnimal.every((c) => c.for === 'animal' || c.for === 'both'));
  for (const s of SPECIES) assert.deepEqual(cosmeticsFor(s), forAnimal);
  assert.deepEqual(cosmeticsFor('nonexistent'), []);
});

test('every cosmetic builds within budget, has no NaN, and fits every allowed actor', () => {
  const actors = [
    ['hunter', createHunter({ color: '#ff8a3d', name: 'Lovec' })],
    ...SPECIES.map((s) => [s, createAnimal(s, { color: '#3da5ff', name: s })]),
  ];
  const box = new THREE.Box3(), center = new THREE.Vector3(), size = new THREE.Vector3(), bonePos = new THREE.Vector3();

  try {
    for (const item of COSMETICS) {
      const standalone = item.build(materials);
      assert.ok(standalone.isGroup, `${item.id}: build() must return THREE.Group`);
      const meshes = meshesOf(standalone);
      const maxCalls = item.id === 'monocle' ? 3 : 2;
      assert.ok(meshes.length >= 1 && meshes.length <= maxCalls, `${item.id}: expected 1-${maxCalls} draw calls, got ${meshes.length}`);
      const tris = triCount(standalone);
      assert.ok(tris > 0 && tris <= 900, `${item.id}: ${tris} triangles exceeds 900`);
      assertNoNaN(standalone, item.id);
    }

    for (const [kind, actor] of actors) {
      const role = kind === 'hunter' ? 'hunter' : 'animal';
      const headSize = HEAD_SIZE[kind];
      for (const item of COSMETICS) {
        const allowed = item.for === 'both' || item.for === role;
        const handle = attachCosmetic(actor, item.id);
        if (!allowed) {
          assert.equal(handle, null, `${item.id} should be rejected on ${kind}`);
          continue;
        }
        assert.ok(handle && handle.group && typeof handle.dispose === 'function', `${item.id} on ${kind}`);
        const bone = handle.group.parent;
        assert.ok(bone && bone.isBone, `${item.id} on ${kind}: must be attached to a Bone`);
        actor.group.updateMatrixWorld(true);
        box.setFromObject(handle.group);
        assert.ok(!box.isEmpty(), `${item.id} on ${kind}: empty bounding box`);
        box.getCenter(center);
        box.getSize(size);
        bone.getWorldPosition(bonePos);
        const dist = center.distanceTo(bonePos);
        const maxDim = Math.max(size.x, size.y, size.z);
        const lim = SLOT_LIMITS[item.slot];
        assert.ok(dist <= headSize * lim.dist, `${item.id} on ${kind}: center dist ${dist.toFixed(3)} too far from ${bone.name} (limit ${(headSize * lim.dist).toFixed(3)})`);
        const ratio = maxDim / headSize;
        assert.ok(ratio >= lim.minRatio && ratio <= lim.maxRatio, `${item.id} on ${kind}: size ratio ${ratio.toFixed(2)} outside [${lim.minRatio}, ${lim.maxRatio}]`);
        handle.dispose();
        assert.equal(handle.group.parent, null);
      }
    }
  } finally {
    for (const [, actor] of actors) actor.dispose();
  }
});

test('attach, replace, invalid id/for, clear and actor.dispose leave no children or leaks', () => {
  const hunter = createHunter({ color: '#ff8a3d', name: 'Franta' });
  const duck = createAnimal('duck', { color: '#3da5ff', name: 'Kacka' });
  const snap = (a) => Object.fromEntries(Object.entries(a.bones).map(([k, b]) => [k, b.children.length]));
  const baseH = snap(hunter), baseD = snap(duck);

  const h1 = attachCosmetic(hunter, 'crown');
  const hEyes = attachCosmetic(hunter, 'sunglasses');
  const hNeck = attachCosmetic(hunter, 'scarf');
  const hBack = attachCosmetic(hunter, 'cape');
  const hBody = attachCosmetic(hunter, 'christmas_jumper');
  assert.ok(h1 && hEyes && hNeck && hBack && hBody);
  assert.equal(hunter.bones.head.children.length, baseH.head + 2);
  assert.equal(hunter.bones.chest.children.length, baseH.chest + 3);

  // Second item in same slot replaces the first
  const h2 = attachCosmetic(hunter, 'viking_helmet');
  assert.ok(h2);
  assert.equal(h1.group.parent, null);
  assert.equal(h2.group.parent, hunter.bones.head);
  assert.equal(hunter.bones.head.children.length, baseH.head + 2);

  // Unknown id or wrong 'for' returns null and changes nothing
  assert.equal(attachCosmetic(hunter, 'no_such_hat'), null);
  assert.equal(attachCosmetic(hunter, 'bell_collar'), null);
  assert.equal(h2.group.parent, hunter.bones.head);
  assert.equal(hNeck.group.parent, hunter.bones.chest);
  assert.equal(attachCosmetic(duck, 'christmas_jumper'), null);
  assert.deepEqual(snap(duck), baseD);

  // Disposing one handle is idempotent and leaves other slots untouched
  hEyes.dispose();
  hEyes.dispose();
  assert.equal(hEyes.group.parent, null);
  assert.equal(hunter.bones.head.children.length, baseH.head + 1);
  assert.equal(h2.group.parent, hunter.bones.head);

  // id === null clears all slots
  assert.equal(attachCosmetic(hunter, null), null);
  assert.deepEqual(snap(hunter), baseH);

  // actor.dispose() clears attached cosmetics and leaves no children on bones
  const d1 = attachCosmetic(duck, 'bell_collar');
  const d2 = attachCosmetic(duck, 'head_duck');
  assert.ok(d1 && d2);
  duck.dispose();
  assert.equal(d1.group.parent, null);
  assert.equal(d2.group.parent, null);
  assert.deepEqual(snap(duck), baseD);
  assert.ok(!LIVE.includes(duck));

  hunter.dispose();
  assert.deepEqual(snap(hunter), baseH);
  assert.ok(!LIVE.includes(hunter));
});

test('geometry and materials are shared between two actors', () => {
  const a = createHunter({ color: '#ff8a3d', name: 'Pepa' });
  const b = createHunter({ color: '#3da5ff', name: 'Lojza' });
  try {
    for (const id of ['crown', 'monocle']) {
      const ha = attachCosmetic(a, id), hb = attachCosmetic(b, id);
      const ma = meshesOf(ha.group), mb = meshesOf(hb.group);
      assert.equal(ma.length, mb.length);
      for (let i = 0; i < ma.length; i++) {
        assert.equal(ma[i].geometry, mb[i].geometry, `${id}: geometry must be shared`);
        assert.equal(ma[i].material, mb[i].material, `${id}: material must be shared`);
      }
      ha.dispose();
      assert.ok(hb.group.parent !== null);
      assert.ok(mb[0].geometry.attributes.position.count > 0);
      hb.dispose();
    }
  } finally {
    a.dispose();
    b.dispose();
  }
});

test('distance culling hides beyond BODY_LODS far, casts shadows only near, and respects FOV', () => {
  const hunter = createHunter({ color: '#ff8a3d', name: 'Jarda' });
  try {
    const h = attachCosmetic(hunter, 'pirate_hat');
    const [mesh] = meshesOf(h.group);
    const full = mesh.geometry.index.count;
    hunter.group.updateMatrixWorld(true);
    const cam = (d, projY = 1.303) => ({
      isPerspectiveCamera: true,
      matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, d, 0, 0, 1] },
      projectionMatrix: { elements: { 5: projY } },
    });

    // Near (< BODY_LODS.far[0] = 8): visible and casts shadow
    mesh.onBeforeRender(null, null, cam(4));
    assert.equal(mesh.geometry.drawRange.count, full);
    assert.equal(mesh.castShadow, true);
    mesh.onAfterRender();
    mesh.onBeforeShadow(null, mesh, cam(4));
    assert.equal(mesh.geometry.drawRange.count, full);
    mesh.onAfterShadow();

    // Mid (between 8 and 30): visible, no shadow
    mesh.onBeforeRender(null, null, cam(18));
    assert.equal(mesh.geometry.drawRange.count, full);
    assert.equal(mesh.castShadow, false);
    mesh.onAfterRender();
    mesh.onBeforeShadow(null, mesh, cam(18));
    assert.equal(mesh.geometry.drawRange.count, 0);
    mesh.onAfterShadow();
    assert.equal(mesh.geometry.drawRange.count, full);

    // Far (>= BODY_LODS.far[1] = 30): hidden, no shadow, drawRange restored after render
    mesh.onBeforeRender(null, null, cam(BODY_LODS.far[1] + 15));
    assert.equal(mesh.geometry.drawRange.count, 0);
    assert.equal(mesh.castShadow, false);
    mesh.onAfterRender();
    assert.equal(mesh.geometry.drawRange.count, full);

    // Scoped FOV (4x zoom) brings a 45 m actor back inside far distance
    mesh.onBeforeRender(null, null, cam(45, 1.303 * 4));
    assert.equal(mesh.geometry.drawRange.count, full);
    mesh.onAfterRender();
  } finally {
    hunter.dispose();
  }
});

test('head cosmetics follow animation and stay on the head when lying dead', () => {
  const wolf = createAnimal('wolf', { color: '#ff8a3d', name: 'Vlk' });
  const hunter = createHunter({ color: '#ff8a3d', name: 'Lovec' });
  const box = new THREE.Box3(), cAlive = new THREE.Vector3(), cDead = new THREE.Vector3(), bDead = new THREE.Vector3();
  try {
    for (const actor of [hunter, wolf]) {
      const h = attachCosmetic(actor, 'santa_hat');
      actor.setState({ dt: 0.016, speed: 0, dead: false });
      actor.group.updateMatrixWorld(true);
      box.setFromObject(h.group).getCenter(cAlive);

      for (let i = 0; i < 40; i++) actor.setState({ dt: 0.05, speed: 0, dead: true });
      actor.group.updateMatrixWorld(true);
      box.setFromObject(h.group).getCenter(cDead);
      actor.bones.head.getWorldPosition(bDead);

      assert.ok(cDead.y < cAlive.y - 0.3, 'cosmetic must drop with the fallen head');
      assert.ok(cDead.distanceTo(bDead) < 0.65, 'cosmetic must remain attached to the dead head bone');
    }
  } finally {
    wolf.dispose();
    hunter.dispose();
  }
});

test('hunter baked hat, glasses and neckwear hide while slot is occupied (except halo) and reappear', () => {
  const hunter = createHunter({ color: '#ff8a3d', name: 'Karel' });
  const shown = (bone) => bone.scale.x > 0.5;
  try {
    assert.ok(hunter.bones.hat && hunter.bones.glasses && hunter.bones.neckwear, 'hunter needs rigid baked bones');
    assert.ok(shown(hunter.bones.hat) && shown(hunter.bones.glasses) && shown(hunter.bones.neckwear));

    const hHead = attachCosmetic(hunter, 'santa_hat');
    assert.ok(hHead);
    assert.equal(shown(hunter.bones.hat), false, 'baked hat must hide for head cosmetics');
    assert.equal(shown(hunter.bones.glasses), true);
    assert.equal(shown(hunter.bones.neckwear), true);

    // Replacing with halo shows the baked hat again
    const hHalo = attachCosmetic(hunter, 'halo');
    assert.ok(hHalo);
    assert.equal(shown(hunter.bones.hat), true, 'halo must keep baked hat visible');

    // Replacing halo with another head item hides the baked hat again
    const hCrown = attachCosmetic(hunter, 'crown');
    assert.ok(hCrown);
    assert.equal(shown(hunter.bones.hat), false);

    // Eyes and neck slots hide baked glasses and baked scarf
    const hEyes = attachCosmetic(hunter, 'sunglasses');
    const hNeck = attachCosmetic(hunter, 'scarf');
    assert.ok(hEyes && hNeck);
    assert.equal(shown(hunter.bones.glasses), false, 'baked glasses must hide for eyes cosmetics');
    assert.equal(shown(hunter.bones.neckwear), false, 'baked scarf must hide for neck cosmetics');

    // Disposing a single slot restores only that baked part
    hEyes.dispose();
    assert.equal(shown(hunter.bones.glasses), true);
    assert.equal(shown(hunter.bones.hat), false);
    assert.equal(shown(hunter.bones.neckwear), false);

    // Clearing all restores every baked part
    attachCosmetic(hunter, null);
    assert.equal(shown(hunter.bones.hat), true);
    assert.equal(shown(hunter.bones.glasses), true);
    assert.equal(shown(hunter.bones.neckwear), true);

    // actor.dispose() also restores baked parts cleanly
    attachCosmetic(hunter, 'pirate_hat');
    attachCosmetic(hunter, 'bow_tie');
    assert.equal(shown(hunter.bones.hat), false);
    assert.equal(shown(hunter.bones.neckwear), false);
  } finally {
    hunter.dispose();
  }
  assert.equal(shown(hunter.bones.hat), true);
  assert.equal(shown(hunter.bones.neckwear), true);
});

test('monocle moustache sits near the jaw bone under the nose, and quadruped scarves stay off the ground', () => {
  const box = new THREE.Box3(), mPos = new THREE.Vector3(), rPos = new THREE.Vector3(), jPos = new THREE.Vector3();
  const hunter = createHunter({ color: '#ff8a3d', name: 'Jirka' });
  try {
    const h = attachCosmetic(hunter, 'monocle');
    hunter.group.updateMatrixWorld(true);
    const moustache = h.group.getObjectByName('moustache');
    const rim = h.group.getObjectByName('rim');
    assert.ok(moustache && rim);
    box.setFromObject(moustache).getCenter(mPos);
    box.setFromObject(rim).getCenter(rPos);
    assert.ok(mPos.y < rPos.y - 0.04, 'hunter moustache must sit below the monocle rim');
    h.dispose();
  } finally {
    hunter.dispose();
  }

  for (const species of SPECIES) {
    const animal = createAnimal(species, { color: '#3da5ff', name: species });
    try {
      const h = attachCosmetic(animal, 'monocle');
      animal.group.updateMatrixWorld(true);
      const moustache = h.group.getObjectByName('moustache');
      const rim = h.group.getObjectByName('rim');
      assert.ok(moustache && rim, `${species}: monocle parts missing`);
      box.setFromObject(moustache).getCenter(mPos);
      box.setFromObject(rim).getCenter(rPos);
      animal.bones.jaw.getWorldPosition(jPos);
      const distJaw = mPos.distanceTo(jPos);
      assert.ok(distJaw < HEAD_SIZE[species] * 0.9, `${species}: moustache too far from jaw (${distJaw.toFixed(3)})`);
      assert.ok(mPos.y < rPos.y, `${species}: moustache must sit below eye level`);
      assert.ok(mPos.z < rPos.z, `${species}: moustache must sit in front of the eyes on the muzzle/bill`);
      if (species === 'duck') {
        // Duck moustache must sit above the upper bill ridge (world y ~ 0.663 at z = -0.352) as one continuous piece
        const origin = new THREE.Vector3(0, 0, 0).applyMatrix4(moustache.matrixWorld);
        assert.ok(origin.y > 0.665, `duck moustache centre y=${origin.y.toFixed(3)} must clear top of bill`);
      }
      h.dispose();
    } finally {
      animal.dispose();
    }
  }
});

test('animal neck rings rest on the bandana outer radius (0.97..1.06), bow_tie has no strap, and fronts stay outside', () => {
  // Baked bandana reference from client/render/models/animals.js (world pos, r, h, tilt)
  const BANDANA_REF = {
    duck:   { pos: [0, 0.50,  -0.152], r: 0.106, h: 0.034, tilt:  0.10 },
    rabbit: { pos: [0, 0.405, -0.135], r: 0.108, h: 0.034, tilt: -0.50 },
    wolf:   { pos: [0, 0.79,  -0.375], r: 0.212, h: 0.065, tilt: -0.75 },
    boar:   { pos: [0, 0.80,  -0.430], r: 0.325, h: 0.085, tilt: -1.15 },
    bear:   { pos: [0, 1.22,  -0.620], r: 0.400, h: 0.120, tilt: -0.85 },
  };
  const NECK_ITEMS = [
    ['scarf', 'coils', 'tail'],
    ['bell_collar', 'collar', 'bell'],
    ['bow_tie', 'strap', 'bow'],
  ];
  const v = new THREE.Vector3(), center = new THREE.Vector3(), axis = new THREE.Vector3();
  const frontBox = new THREE.Box3(), frontCenter = new THREE.Vector3();

  for (const species of SPECIES) {
    const b = BANDANA_REF[species];
    const rOut = b.r + b.h * 0.3;
    const bandanaFrontZ = b.pos[2] - rOut * Math.cos(b.tilt);
    const animal = createAnimal(species, { color: '#3da5ff', name: species });
    try {
      for (const [id, ringName, frontName] of NECK_ITEMS) {
        const h = attachCosmetic(animal, id);
        assert.ok(h, `${id} must attach on ${species}`);
        animal.group.updateMatrixWorld(true);
        const ring = h.group.getObjectByName(ringName);
        const front = h.group.getObjectByName(frontName);
        assert.ok(ring && front, `${id} on ${species}: missing ${ringName}/${frontName}`);

        if (id === 'bow_tie') {
          assert.equal(ring.visible, false, `${species}: bow_tie must not show a strap on animals`);
        } else {
          // Measure true middle-line radius of the ring around its tilted neck axis
          ring.getWorldPosition(center);
          axis.set(0, Math.cos(b.tilt), Math.sin(b.tilt)).normalize();
          const posAttr = ring.geometry.attributes.position;
          let sumR = 0;
          for (let i = 0; i < posAttr.count; i++) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(ring.matrixWorld).sub(center);
            v.addScaledVector(axis, -v.dot(axis));
            sumR += v.length();
          }
          const midR = sumR / posAttr.count;
          const ratio = midR / rOut;
          assert.ok(ratio >= 0.97 && ratio <= 1.06, `${id} on ${species}: ring middle-line ratio ${ratio.toFixed(3)} outside [0.97, 1.06]`);
        }

        // Front attachment (bell, bow, tail) must sit outside (more forward -Z than) the bandana's front point and stay off the ground
        frontBox.setFromObject(front);
        frontBox.getCenter(frontCenter);
        assert.ok(frontBox.min.z < bandanaFrontZ, `${id} on ${species}: ${frontName} min.z ${frontBox.min.z.toFixed(3)} not outside bandana front ${bandanaFrontZ.toFixed(3)}`);
        assert.ok(frontCenter.z < bandanaFrontZ, `${id} on ${species}: ${frontName} center.z ${frontCenter.z.toFixed(3)} not outside bandana front ${bandanaFrontZ.toFixed(3)}`);
        assert.ok(frontBox.min.y > 0.05, `${id} on ${species}: ${frontName} touches ground (min.y=${frontBox.min.y.toFixed(3)})`);
        h.dispose();
      }
    } finally {
      animal.dispose();
    }
  }
});
