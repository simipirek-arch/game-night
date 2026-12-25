// Screen-centre elements: crosshair, scope, distinct hit/head/block/kill markers, pooled damage numbers, damage direction, hold ring and prompt.
import { el, svg, setShown, setText, setTransform, setClass, setVar, replay } from './dom.js';

const RING = 2 * Math.PI * 26;
const DMG_POOL_SIZE = 24;

function skullSvg() {
  return svg('svg', { viewBox: '0 0 20 20', class: 'dmg-icon dmg-skull', 'aria-hidden': 'true' },
    svg('path', { d: 'M10 2C5.6 2 2.5 5 2.5 9c0 2.5 1.3 4.5 3.1 5.6V17h8.8v-2.4c1.8-1.1 3.1-3.1 3.1-5.6C17.5 5 14.4 2 10 2z', fill: 'currentColor' }),
    svg('circle', { cx: 7.2, cy: 9.4, r: 1.7, fill: 'var(--line, #0d0906)' }),
    svg('circle', { cx: 12.8, cy: 9.4, r: 1.7, fill: 'var(--line, #0d0906)' }),
    svg('path', { d: 'M9.3 12.6L10 11l.7 1.6zM7.6 14.8v2.2M10 14.8v2.2M12.4 14.8v2.2', stroke: 'var(--line, #0d0906)', 'stroke-width': 1.2, 'stroke-linecap': 'round' }),
  );
}

function shieldSvg() {
  return svg('svg', { viewBox: '0 0 20 20', class: 'dmg-icon dmg-shield', 'aria-hidden': 'true' },
    svg('path', { d: 'M10 2L3.5 4.8v5c0 4.2 2.8 7.5 6.5 8.7 3.7-1.2 6.5-4.5 6.5-8.7v-5L10 2z', fill: 'currentColor', stroke: 'var(--line, #0d0906)', 'stroke-width': 1.2 }),
  );
}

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

  // Pooled floating damage numbers: pre-allocated once with crisp inline SVG icons, never created/destroyed in combat.
  const dmgPool = Array.from({ length: DMG_POOL_SIZE }, () => {
    const val = el('span', 'dmg-val');
    const num = el('div', 'dmg-num', val, skullSvg(), shieldSvg());
    num.addEventListener('animationend', () => num.classList.remove('pop'));
    return { node: num, val };
  });
  let nextDmg = 0;
  let dmgEnabled = true;
  const dmgLayer = el('div', 'dmg-layer', ...dmgPool.map((p) => p.node));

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
    applySettings(s) {
      if (!s) return;
      if (s.crosshairColor) setVar(cross, '--ch-color', s.crosshairColor);
      if (Number.isFinite(s.crosshairSize)) setVar(cross, '--ch-scale', s.crosshairSize.toFixed(2));
      if (typeof s.dmgNumbers === 'boolean') dmgEnabled = s.dmgNumbers;
    },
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
      if (!dmgEnabled) return;
      const slot = dmgPool[nextDmg];
      nextDmg = (nextDmg + 1) % DMG_POOL_SIZE;
      // Small deterministic spread by pool index so rapid shotgun pellets remain readable.
      const jitterX = (((nextDmg * 7) % 11) - 5) * 0.004;
      const jitterY = (((nextDmg * 5) % 9) - 4) * 0.003;
      const px = Math.min(0.95, Math.max(0.05, Number(x) + jitterX)) * 100;
      const py = Math.min(0.92, Math.max(0.08, Number(y) + jitterY)) * 100;
      const val = Math.round(Math.abs(Number(amt) || 0));
      let text = String(val);
      if (kind === 'block') text = val > 0 ? String(val) : 'KRYT';
      else if (kind === 'head') text = `${val}!`;
      slot.val.textContent = text;
      slot.node.dataset.kind = kind;
      slot.node.style.left = `${px.toFixed(2)}%`;
      slot.node.style.top = `${py.toFixed(2)}%`;
      replay(slot.node, 'pop');
    },
    /** angle: radians relative to the view direction, 0 = ahead, positive = to the right. */
    damageFrom(angle) {
      const arc = arcs[nextArc];
      nextArc = (nextArc + 1) % arcs.length;
      arc.style.transform = `rotate(${angle}rad)`;
      replay(arc, 'show');
    },
    clear() {
      for (const slot of dmgPool) slot.node.classList.remove('pop');
      hit.classList.remove('show');
    },
  };
}
