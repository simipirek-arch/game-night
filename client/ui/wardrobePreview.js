// The turning figure in the wardrobe: one small renderer of its own, made when the wardrobe is opened first and thrown away with its
// context before a match starts (dispose), so that the game has the graphics card for itself. It draws only while it is seen.
import * as THREE from 'three';
import { attachCosmetic, createAnimal, createHunter } from '../render/models.js';
import { TEAM_COLORS } from '../../shared/defs.js';

const SIZE = { hunter: [1.78, 3.5], duck: [0.62, 1.45], rabbit: [0.8, 1.75], wolf: [1.05, 2.8], boar: [1.1, 2.7], bear: [1.75, 4.3] }; // height that has to fit, distance of the camera
const TURN = 0.7;            // radians per second

export function createPreview(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20), pivot = new THREE.Group();
  const sun = new THREE.DirectionalLight('#fff0d8', 3.2), rim = new THREE.DirectionalLight('#8fc4ff', 1.6), sky = new THREE.HemisphereLight('#dfeaff', '#5a4630', 1.7);
  sun.position.set(1.5, 2.5, 3); rim.position.set(-2.5, 1.5, -2.5);
  scene.add(sun, rim, sky, pivot);
  let model = null, key = '', hat = null, raf = 0, last = 0, time = 0, spin = 0, held = false, w = 0, h = 0;
  const state = { speed: 0, vy: 0, flags: 1, pitch: 0, weapon: null, arm: null, dt: 0, time: 0, down: false, dead: false, seat: 0, steer: 0, move: 0, blocking: false, revving: false };

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!model || !canvas.clientWidth) return;
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
      w = canvas.clientWidth; h = canvas.clientHeight;
      gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      gl.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    time += dt;
    if (!held) spin += dt * TURN;
    pivot.rotation.y = spin;
    state.dt = dt; state.time = time;
    model.setState(state);
    gl.render(scene, camera);
  }
  canvas.addEventListener('pointerdown', (e) => { held = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (held) spin += e.movementX * 0.012; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { held = false; });

  function clear() { model?.dispose(); model = null; key = ''; hat = null; pivot.clear(); }
  return {
    /** kind 'hunter' or a species; name decides the hunter's clothes. */
    show(kind, name, id) {
      const next = `${kind}|${kind === 'hunter' ? name : ''}`;
      if (next !== key) {
        clear();
        key = next;
        model = kind === 'hunter' ? createHunter({ color: TEAM_COLORS.A, name }) : createAnimal(kind, { color: TEAM_COLORS.A });
        model.setTagVisible(false);
        pivot.add(model.group);
        const [tall, far] = SIZE[kind];
        spin = Math.PI - 0.45; // models look towards -z; first seen from the front, a little from the side
        camera.position.set(0, tall * 0.72, far * 1.12); camera.lookAt(0, tall * 0.6, 0);
      }
      if (id === hat) return;
      hat = id;
      attachCosmetic(model, null);
      if (id) attachCosmetic(model, id);
    },
    start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    dispose() { this.stop(); clear(); gl.dispose(); gl.forceContextLoss(); },
  };
}
