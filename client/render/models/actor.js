// Shared behaviour of hunters and animals: hit flash, one-shot timers, name tag, carry slot.
import * as THREE from 'three';
import { bodyMaterial, flashMaterial } from './materials.js';
import { Timers } from './anim.js';

function createTag(text, color, y) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 36px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 8; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(15,18,22,0.85)';
  ctx.strokeText(text, 128, 32, 240);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32, 240);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false, transparent: true }));
  sprite.scale.set(1.5, 0.375, 1);
  sprite.position.y = y;
  sprite.renderOrder = 10;
  sprite.visible = false;
  return sprite;
}

export class Actor {
  #flash = 0;

  constructor(model, { name, color, headY, tagY, times }) {
    this.group = new THREE.Group();
    const { mesh, bones } = model.instance(bodyMaterial);
    this.mesh = mesh;
    this.bones = bones;
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    this.headY = headY;
    this.times = times;
    this.timers = new Timers();
    /** Parent a carried carcass here. */
    this.carrySlot = bones.carry;
    this.tag = name ? createTag(name, color ?? '#ffffff', tagY) : null;
    if (this.tag) this.group.add(this.tag);
  }

  setTagVisible(visible) { if (this.tag) this.tag.visible = visible; }

  flash() { this.#flash = 0.09; this.mesh.material = flashMaterial; }

  trigger(name, duration) { this.timers.start(name, duration ?? this.times[name] ?? 0.4); }

  setState(state) {
    this.timers.update(state.dt);
    if (this.#flash > 0 && (this.#flash -= state.dt) <= 0) this.mesh.material = bodyMaterial;
    this.animate(state);
  }

  dispose() {
    this.group.removeFromParent();
    this.mesh.skeleton.dispose();
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }
}
