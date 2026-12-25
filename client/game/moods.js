// What the wildlife is up to, shown above its head for a moment, and flames on whoever burns.
import * as THREE from 'three';

const ICONS = { alert: ['!', '#ffd23d'], warn: ['!!', '#ff7a1e'], flee: ['💨', '#dfefff'], howl: ['🌙', '#bcd0ff'], charge: ['💢', '#ff4a2a'], stun: ['💫', '#ffe27a'], steal: ['💰', '#ffd23d'], rage: ['😡', '#ff4a2a'] };
const SHOW = 1.8, FAR = 70; // seconds, metres
const FLAMES = 0.05;        // seconds between two flames of a burning actor

const textures = new Map();
function texture(k) {
  if (textures.has(k)) return textures.get(k);
  const c = document.createElement('canvas'), g = c.getContext('2d'), [text, color] = ICONS[k];
  c.width = c.height = 96;
  g.font = '900 64px "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(20,14,10,.85)'; g.fillStyle = color;
  g.strokeText(text, 48, 52); g.fillText(text, 48, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  textures.set(k, t);
  return t;
}

const _p = new THREE.Vector3();
/** One puff of fire at a point, moving with v. */
export function flame(fx, x, y, z, vx, vy, vz, life, size) {
  const s = fx.sprites;
  if (!s?.spawn) return;
  _p.set(x, y, z);
  const o = s.spawn(_p, 'fire', life, size);
  s.velocity(o, vx, vy, vz);
  s.light(o, 0xffc060, 0xff5a14, 1.6);
}

export function createMoods({ scene, actors, fx, camera }) {
  const shown = new Map(), burning = new Map();
  function drop(id) { const m = shown.get(id); if (m) { scene.remove(m.sprite); m.sprite.material.dispose(); shown.delete(id); } }
  return {
    show(id, k) {
      if (!ICONS[k]) return;
      drop(id);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(k), transparent: true, depthWrite: false, fog: false }));
      sprite.visible = false;
      scene.add(sprite);
      shown.set(id, { sprite, left: SHOW });
    },
    /** time 0 = put out. */
    burn(id, time) { if (time > 0) burning.set(id, { left: time, next: 0 }); else burning.delete(id); },
    burns: (id) => burning.get(id)?.left ?? 0,
    update(dt, myId, body) {
      for (const [id, m] of shown) {
        const a = actors.get(id);
        m.left -= dt;
        if (m.left <= 0 || !a) { drop(id); continue; }
        const far = Math.hypot(a.pos[0] - camera.position.x, a.pos[2] - camera.position.z), pop = Math.min(1, (SHOW - m.left) * 7), size = (0.55 + far * 0.018) * pop;
        m.sprite.visible = a.visible && far < FAR;
        m.sprite.position.set(a.pos[0], a.pos[1] + a.spec.height + 0.45 + size * 0.4, a.pos[2]);
        m.sprite.scale.set(size, size, 1);
        m.sprite.material.opacity = Math.min(1, m.left * 2.5);
      }
      for (const [id, b] of burning) {
        const a = id === myId ? null : actors.get(id), p = id === myId ? body : a?.pos;
        b.left -= dt; b.next -= dt;
        if (b.left <= 0 || !p) { burning.delete(id); continue; }
        if (b.next > 0 || a && !a.visible) continue;
        b.next = FLAMES;
        const r = a ? a.spec.radius : 0.6, h = a ? a.spec.height : 0.2, t = Math.random() * 6.28;
        flame(fx, p[0] + Math.cos(t) * r * 0.8, p[1] + Math.random() * h * 0.9 + 0.1, p[2] + Math.sin(t) * r * 0.8, 0, 1.6 + Math.random(), 0, 0.35 + Math.random() * 0.2, 0.25 + r * 0.35);
        if (a && Math.random() < 0.12) fx.smoke([p[0], p[1] + h, p[2]]);
      }
    },
    clear() { for (const id of [...shown.keys()]) drop(id); burning.clear(); },
  };
}
