// Shared behaviour of hunters and animals: hit flash, one-shot timers, name tag, carry slot.
import * as THREE from 'three';
import { bodyMaterial, flashMaterial, revealMaterial } from './materials.js';
import { Timers } from './anim.js';
import { BODY_LODS, useLods } from './lod.js';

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

let markMaterial = null;
/** Red arrow of constant size on the screen, visible through everything. */
function createMark(y) {
  if (!markMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(56, 12); ctx.lineTo(32, 54); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#1b130d'; ctx.stroke();
    ctx.fillStyle = '#ff3b2f'; ctx.fill();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    markMaterial = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false, transparent: true, sizeAttenuation: false });
  }
  const sprite = new THREE.Sprite(markMaterial);
  sprite.scale.set(0.045, 0.045, 1);
  sprite.center.set(0.5, 0);
  sprite.position.y = y;
  sprite.renderOrder = 11;
  return sprite;
}

/** Everybody who is drawn at the moment; the effects look here for whose fluff flies, who fell and who left a footprint. */
export const LIVE = [];

export class Actor {
  #flash = 0; #skin = bodyMaterial; #reveal = null;

  constructor(model, { name, color, headY, tagY, times }) {
    this.group = new THREE.Group();
    const { mesh, bones } = model.instance(bodyMaterial);
    this.mesh = mesh;
    this.bones = bones;
    mesh.castShadow = mesh.receiveShadow = true;
    useLods(mesh, model, BODY_LODS);
    this.group.add(mesh);
    this.headY = headY;
    this.tagY = tagY;
    this.times = times;
    this.timers = new Timers();
    this.color = color; this.lying = 0; // 0 stands, 1 down, 2 dead
    LIVE.push(this);
    /** Parent a carried carcass here. */
    this.carrySlot = bones.carry;
    this.tag = name ? createTag(name, color ?? '#ffffff', tagY) : null;
    if (this.tag) this.group.add(this.tag);
  }

  setTagVisible(visible) { if (this.tag) this.tag.visible = visible; }

  /** Usual material of the body; a hit flash covers it for a moment. */
  setSkin(material) {
    if (this.#skin === material) return;
    if (this.mesh.material === this.#skin) this.mesh.material = material;
    this.#skin = material;
  }

  /** Red silhouette and arrow that show through walls. */
  setRevealed(on) {
    if (on && !this.#reveal) {
      const ghost = new THREE.SkinnedMesh(this.mesh.geometry, revealMaterial);
      ghost.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      ghost.frustumCulled = false;
      ghost.renderOrder = 9;
      ghost.onBeforeRender = this.mesh.onBeforeRender; ghost.onAfterRender = this.mesh.onAfterRender;
      this.#reveal = [ghost, createMark(this.tagY)];
      this.group.add(...this.#reveal);
    }
    if (this.#reveal) for (const part of this.#reveal) part.visible = on;
  }

  flash() { this.#flash = 0.09; this.mesh.material = flashMaterial; }

  trigger(name, duration) { this.timers.start(name, duration ?? this.times[name] ?? 0.4); }

  get flashing() { return this.#flash > 0; }

  setState(state) {
    this.lying = state.dead ? 2 : state.down ? 1 : 0;
    this.timers.update(state.dt);
    if (this.#flash > 0 && (this.#flash -= state.dt) <= 0) this.mesh.material = this.#skin;
    this.animate(state);
  }

  dispose() {
    const i = LIVE.indexOf(this); if (i >= 0) LIVE.splice(i, 1);
    this.group.removeFromParent();
    this.mesh.skeleton.dispose();
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }
}
