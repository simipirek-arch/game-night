// Screen-centre elements: crosshair, scope, hitmarker, damage direction, hold ring and prompt.
import { el, svg, setShown, setText, setTransform, setClass, replay } from './dom.js';

const RING = 2 * Math.PI * 26;

export function createCrosshair() {
  const arms = ['up', 'down', 'left', 'right'].map((dir) => el('i', `arm arm-${dir}`));
  const cross = el('div', 'crosshair', ...arms, el('i', 'dot'));

  const scope = el('div', 'scope',
    el('div', 'scope-lens', el('i', 'scope-h'), el('i', 'scope-v'), el('i', 'scope-dot')));

  const hit = el('div', 'hitmarker', el('i'), el('i'), el('i'), el('i'));
  hit.addEventListener('animationend', () => hit.classList.remove('show'));

  const arcs = Array.from({ length: 4 }, () => {
    const arc = el('div', 'damage-arc', el('i'));
    arc.addEventListener('animationend', () => arc.classList.remove('show')); // bubbles from the <i>
    return arc;
  });
  let nextArc = 0;

  const ringFill = svg('circle', { cx: 30, cy: 30, r: 26, class: 'ring-fill', 'stroke-dasharray': RING });
  const ring = svg('svg', { viewBox: '0 0 60 60', class: 'hold-ring' },
    svg('circle', { cx: 30, cy: 30, r: 26, class: 'ring-back' }), ringFill);
  const holdLabel = el('div', 'hold-label');
  const holdBox = el('div', 'hold', ring, holdLabel);
  const promptText = el('div', 'prompt');

  const node = el('div', 'center-layer', scope, ...arcs, cross, hit, holdBox, promptText);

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
    hitmarker(kind) {
      hit.dataset.kind = kind;
      replay(hit, 'show');
    },
    /** angle: radians relative to the view direction, 0 = ahead, positive = to the right. */
    damageFrom(angle) {
      const arc = arcs[nextArc];
      nextArc = (nextArc + 1) % arcs.length;
      arc.style.transform = `rotate(${angle}rad)`;
      replay(arc, 'show');
    },
  };
}
