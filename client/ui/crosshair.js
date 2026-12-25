// Screen-centre elements: crosshair, scope, distinct hit/head/block/kill markers, pooled damage numbers, damage direction, hold ring and prompt.
import { el, svg, setShown, setText, setTransform, setClass, replay } from './dom.js';

const RING = 2 * Math.PI * 26;
const DMG_POOL_SIZE = 24;

export function createCrosshair() {
  const arms = ['up', 'down', 'left', 'right'].map((dir) => el('i', `arm arm-${dir}`));
  const cross = el('div', 'crosshair', ...arms, el('i', 'dot'));

  const scope = el('div', 'scope',
    el('div', 'scope-lens', el('i', 'scope-h'), el('i', 'scope-v'), el('i', 'scope-dot')));

  // 4 main ticks + outer kill ticks + head ring accent (visibility controlled by data-kind in CSS)
  const hit = el('div', 'hitmarker',
    el('i', 'hm-tick'), el('i', 'hm-tick'), el('i', 'hm-tick'), el('i', 'hm-tick'),
    el('i', 'hm-outer'), el('i', 'hm-outer'), el('i', 'hm-outer'), el('i', 'hm-outer'),
    el('span', 'hm-ring'));
  hit.addEventListener('animationend', () => hit.classList.remove('show'));

  const arcs = Array.from({ length: 4 }, () => {
    const arc = el('div', 'damage-arc', el('i'));
    arc.addEventListener('animationend', () => arc.classList.remove('show')); // bubbles from the <i>
    return arc;
  });
  let nextArc = 0;

  // Pooled floating damage numbers: pre-allocated once, never created/destroyed in combat.
  const dmgPool = Array.from({ length: DMG_POOL_SIZE }, () => {
    const num = el('div', 'dmg-num');
    num.addEventListener('animationend', () => num.classList.remove('pop'));
    return num;
  });
  let nextDmg = 0;
  const dmgLayer = el('div', 'dmg-layer', ...dmgPool);

  const ringFill = svg('circle', { cx: 30, cy: 30, r: 26, class: 'ring-fill', 'stroke-dasharray': RING });
  const ring = svg('svg', { viewBox: '0 0 60 60', class: 'hold-ring' },
    svg('circle', { cx: 30, cy: 30, r: 26, class: 'ring-back' }), ringFill);
  const holdLabel = el('div', 'hold-label');
  const holdBox = el('div', 'hold', ring, holdLabel);
  const promptText = el('div', 'prompt');

  const node = el('div', 'center-layer', scope, ...arcs, dmgLayer, cross, hit, holdBox, promptText);

  let gap = -1;
  let ringPct = -1;

  return {
    node,
    update({ spread, scoped, visible, simple, prompt, hold }) {
      setShown(cross, visible && !scoped);
      setClass(cross, 'simple', simple);
      setClass(scope, 'on', scoped);
      // Cone half-angle in degrees to pixels; an approximation that does not depend on the FOV setting.
      const nextGap = Math.round(4 + Math.min(12, spread || 0) * (window.innerHeight / 90));
      if (nextGap !== gap) {
        gap = nextGap;
        const offsets = [`0,${-gap}px`, `0,${gap}px`, `${-gap}px,0`, `${gap}px,0`];
        arms.forEach((arm, i) => setTransform(arm, `translate(${offsets[i]})`));
      }
      setShown(holdBox, !!hold);
      if (hold) {
        setText(holdLabel, hold.label);
        const pct = Math.round(Math.min(1, Math.max(0, hold.pct)) * 100);
        if (pct !== ringPct) {
          ringPct = pct;
          ringFill.style.strokeDashoffset = String(RING * (1 - pct / 100));
        }
      }
      setShown(promptText, !!prompt && !hold);
      if (prompt) setText(promptText, prompt);
    },
    /** kind: 'hit' | 'head' | 'tough' | 'block' | 'kill' */
    hitmarker(kind = 'hit') {
      hit.dataset.kind = kind === 'block' ? 'tough' : kind;
      replay(hit, 'show');
    },
    /** Pooled damage number at normalised screen coordinates x, y in 0..1. */
    dmgNumber({ x = 0.5, y = 0.5, amt = 0, kind = 'hit' } = {}) {
      const slot = dmgPool[nextDmg];
      nextDmg = (nextDmg + 1) % DMG_POOL_SIZE;
      // Small deterministic spread by pool index so rapid shotgun pellets remain readable.
      const jitterX = (((nextDmg * 7) % 11) - 5) * 0.004;
      const jitterY = (((nextDmg * 5) % 9) - 4) * 0.003;
      const px = Math.min(0.95, Math.max(0.05, Number(x) + jitterX)) * 100;
      const py = Math.min(0.92, Math.max(0.08, Number(y) + jitterY)) * 100;
      const val = Math.round(Math.abs(Number(amt) || 0));
      let text = String(val);
      if (kind === 'block') text = val > 0 ? `${val} 🛡` : 'KRYT';
      else if (kind === 'head') text = `${val}!`;
      else if (kind === 'kill') text = `${val} ☠`;
      slot.textContent = text;
      slot.dataset.kind = kind;
      slot.style.left = `${px.toFixed(2)}%`;
      slot.style.top = `${py.toFixed(2)}%`;
      replay(slot, 'pop');
    },
    /** angle: radians relative to the view direction, 0 = ahead, positive = to the right. */
    damageFrom(angle) {
      const arc = arcs[nextArc];
      nextArc = (nextArc + 1) % arcs.length;
      arc.style.transform = `rotate(${angle}rad)`;
      replay(arc, 'show');
    },
    clear() {
      for (const slot of dmgPool) slot.classList.remove('pop');
      hit.classList.remove('show');
    },
  };
}
