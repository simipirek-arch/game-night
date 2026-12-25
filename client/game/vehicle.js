// The truck on this client: simulated here for its owner, interpolated for everybody else.
import { TRUCK } from '../../shared/defs.js';
import { angleDiff, lerp, lerpAngle, round, roundVec } from './math.js';
import { createHistory } from './history.js';
import { createTruckState, setTruckPose, stepTruck, truckPoint } from './truck.js';

const BLEND = 9; // how fast the visual offset after a hand-over disappears
const newPose = () => ({ p: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, steer: 0 });
function copyPose(to, from) {
  to.p[0] = from.p[0]; to.p[1] = from.p[1]; to.p[2] = from.p[2];
  to.yaw = from.yaw; to.pitch = from.pitch; to.roll = from.roll; to.steer = from.steer || 0;
}
const ANGLES = ['yaw', 'pitch', 'roll'];

export function createVehicle({ scene, models, world, fx, audio }) {
  const model = models.createTruck();
  scene.add(model.group);
  model.group.rotation.order = 'YXZ';
  const history = createHistory();
  const sim = createTruckState(), before = newPose(), snap = newPose();
  const offset = newPose();
  const read = { p: [0, 0, 0], a: [0, 0, 0], v: [0, 0, 0] };
  const look = { steer: 0, speed: 0, hpPct: 1, flipped: false, up: { engine: 0, armor: 0, rails: 0 }, dt: 0, driver: false };
  let smokeIn = 0, crashCool = 0;
  const point = [0, 0, 0];

  const t = {
    model, sim,
    own: false,
    ready: false,
    view: newPose(),       // what is drawn; cameras and seats use it too
    snap,                  // interpolated from the server even while we own the truck
    tickPose: newPose(),   // pose used by the last movement step
    v: [0, 0, 0], speed: 0, flipped: false,
    history,
    /** Newest pose known to the server; riders on foot report themselves relative to it. */
    get latest() {
      const s = history.last;
      return s ? { p: [s[1], s[2], s[3]], yaw: s[4], pitch: s[5], roll: s[6] } : t.view;
    },
    snapshot(ts, tr) { history.push([ts, tr[0], tr[1], tr[2], tr[3], tr[4], tr[5], tr[6], tr[7]]); },
    /** The server moved the truck (new round). */
    teleport(p, yaw) {
      history.clear();
      const pose = { p, yaw, pitch: 0, roll: 0 };
      setTruckPose(sim, pose); copyPose(before, sim); copyPose(t.view, sim); copyPose(snap, sim); copyPose(t.tickPose, sim);
      for (const k of ANGLES) offset[k] = 0;
      offset.p.fill(0);
      t.v.fill(0); t.ready = true;
    },
    setOwner(own) {
      if (own === t.own) return;
      t.own = own;
      if (own) {
        const s = history.last;
        if (s) {
          setTruckPose(sim, { p: [s[1], s[2], s[3]], yaw: s[4], pitch: s[5], roll: s[6], steer: s[7] }, t.v);
          copyPose(before, sim);
        }
        rebase(sim);
      } else rebase(snap);
    },
    impulse(v) { for (let i = 0; i < 3; i++) sim.v[i] += v[i]; if (v[1] > 0.5) sim.ground = false; },
    step(input, dt, engine) {
      copyPose(before, sim);
      stepTruck(sim, input, dt, world, { engine, flipped: t.flipped }, contact);
    },
    /** Before the movement steps: advance the interpolation. */
    interpolate(time) {
      const s = history.sample(time, 3, read);
      if (!s) return;
      if (!t.ready) { t.ready = true; t.teleport([s[1], s[2], s[3]], s[4]); history.push(s); }
      for (let i = 0; i < 3; i++) snap.p[i] = read.p[i];
      snap.yaw = read.a[0]; snap.pitch = read.a[1]; snap.roll = read.a[2]; snap.steer = s[7];
      if (!t.own) { setView(snap, snap, 1); for (let i = 0; i < 3; i++) t.v[i] = read.v[i]; t.speed = s[8]; }
    },
    /** After the movement steps: place the model. alpha = fraction of the unfinished step. */
    update(dt, alpha, info, camPos) {
      const k = Math.exp(-BLEND * dt);
      for (let i = 0; i < 3; i++) offset.p[i] *= k;
      for (const a of ANGLES) offset[a] *= k;
      if (t.own) { setView(before, sim, alpha); for (let i = 0; i < 3; i++) t.v[i] = sim.v[i]; t.speed = sim.speed; }
      const g = model.group, v = t.view;
      g.position.set(v.p[0], v.p[1], v.p[2]);
      g.rotation.set(v.pitch, v.yaw, v.roll);
      look.steer = -v.steer; // the model turns right for positive values, the simulation left
      look.speed = t.speed; look.dt = dt;
      look.hpPct = info ? info.hp / info.maxHp : 1; look.flipped = t.flipped; look.driver = !!info && info.seats[0] != null;
      if (info?.up) look.up = info.up;
      model.setState(look);
      effects(dt, info, camPos);
    },
    seat(i, out) { return truckPoint(t.view, TRUCK.seats[i].pos, out); },
    message() {
      const m = { t: 'tr', p: roundVec(sim.p, 3), y: round(sim.yaw, 4), x: round(sim.pitch, 3), r: round(sim.roll, 3), v: roundVec(sim.v), st: round(sim.steer), b: round(sim.bump) };
      sim.bump = 0;
      return m;
    },
    dispose() { audio.engine(false); scene.remove(g()); model.dispose(); },
  };
  const g = () => model.group;

  function contact(kind, speed) {
    if (crashCool > 0) return;
    crashCool = 0.25;
    audio.play('truck_hit', { pos: sim.p, vol: Math.min(1, speed / 12) });
    if (kind === 'crash') fx.dust(sim.p);
    t.onContact?.(kind, speed);
  }

  /** Keeps the picture where it is while the source of the pose changes. */
  function rebase(source) {
    for (let i = 0; i < 3; i++) offset.p[i] = t.view.p[i] - source.p[i];
    for (const a of ANGLES) offset[a] = angleDiff(source[a], t.view[a]);
    if (Math.hypot(...offset.p) > 8) { offset.p.fill(0); for (const a of ANGLES) offset[a] = 0; }
  }

  function setView(a, b, k) {
    const v = t.view;
    for (let i = 0; i < 3; i++) v.p[i] = lerp(a.p[i], b.p[i], k) + offset.p[i];
    for (const n of ANGLES) v[n] = lerpAngle(a[n], b[n], k) + offset[n];
    v.steer = lerp(a.steer, b.steer, k);
  }

  function effects(dt, info, camPos) {
    crashCool -= dt; smokeIn -= dt;
    if (!info) return;
    const near = Math.hypot(t.view.p[0] - camPos.x, t.view.p[2] - camPos.z) < 90;
    const running = !t.flipped && (info.seats[0] != null || Math.abs(t.speed) > 1.5);
    audio.engine(running && near, Math.abs(t.speed), t.view.p);
    if (!near || smokeIn > 0) return;
    const pct = info.hp / info.maxHp;
    if (pct < 0.4 || t.flipped) {
      smokeIn = pct < 0.2 || t.flipped ? 0.09 : 0.22;
      fx.smoke(truckPoint(t.view, [0, 1.15, -1.9], point));
    } else if (Math.abs(t.speed) > 9) {
      smokeIn = 0.12;
      const ground = world.map.groundType(t.view.p[0], t.view.p[2]);
      if (ground !== 'asphalt' && ground !== 'stone') fx.dust(truckPoint(t.view, [Math.random() < 0.5 ? -0.9 : 0.9, 0.1, 1.7], point));
    }
  }
  return t;
}
export { copyPose };
