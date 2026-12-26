// The truck on this client: simulated here for its owner, interpolated for everybody else.
import { MOUNTED, TRUCK } from '../../shared/defs.js';
import { angleDiff, clamp, lerp, lerpAngle, rotateByPose, round, roundVec } from './math.js';
import { createHistory } from './history.js';
import { createSfx } from './sfx.js';
import { createTruckState, setTruckPose, stepTruck, truckPoint } from './truck.js';

const UP = [0, 1, 0];
const BLEND = 9; // how fast the visual offset after a hand-over disappears
const newPose = () => ({ p: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, steer: 0 });
function copyPose(to, from) {
  to.p[0] = from.p[0]; to.p[1] = from.p[1]; to.p[2] = from.p[2];
  to.yaw = from.yaw; to.pitch = from.pitch; to.roll = from.roll; to.steer = from.steer || 0;
}
const ANGLES = ['yaw', 'pitch', 'roll'];
const SOFT = new Set(['snow', 'dirt', 'grass', 'sand', 'water']);
const WHEELS = [[-0.92, 0, 1.55], [0.92, 0, 1.55], [-0.92, 0, -1.55], [0.92, 0, -1.55]]; // rear, rear, front, front
const TRACK_STEP = 0.55, TRACK_WIDTH = 0.27;

export function createVehicle({ scene, models, world, fx, audio }) {
  const model = models.createTruck(), sfx = createSfx(audio);
  scene.add(model.group);
  model.group.rotation.order = 'YXZ';
  const history = createHistory();
  const sim = createTruckState(), before = newPose(), snap = newPose();
  const offset = newPose();
  const read = { p: [0, 0, 0], a: [0, 0, 0], v: [0, 0, 0] };
  const look = { steer: 0, speed: 0, hpPct: 1, flipped: false, up: { engine: 0, armor: 0, rails: 0 }, dt: 0, driver: false, sus: { y: 0, pitch: 0, roll: 0 }, slip: 0 };
  let smokeIn = 0, crashCool = 0;
  const point = [0, 0, 0], up = [0, 1, 0], throwBack = [0, 0, 0];
  const sus = look.sus, susV = { y: 0, pitch: 0, roll: 0 }, goal = { y: 0, pitch: 0, roll: 0 }, lastV = [0, 0, 0]; // body on its springs, on top of the simulated pose
  const tracks = WHEELS.map(() => ({ p: [0, 0, 0], on: false, spray: 0 }));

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
    step(input, dt, engine, nitro = false, grip = 1) {
      copyPose(before, sim);
      stepTruck(sim, input, dt, world, { engine, nitro, grip, flipped: t.flipped }, contact);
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
      suspension(dt);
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
    /** Where the machine gun on the bed spits its bullets: a Vector3 or an array. */
    gunMuzzle(out) {
      if (model.gunMuzzle) return model.gunMuzzle(out);
      truckPoint(t.view, MOUNTED.pivot, point);
      return out.set ? out.set(point[0], point[1], point[2]) : point;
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
    susV.y -= Math.min(speed, 12) * 0.06; susV.pitch -= kind === 'crash' ? Math.min(speed, 14) * 0.035 : 0;
    if (kind === 'crash') fx.sparks(truckPoint(t.view, [0, 0.7, -2.4], point), up, Math.min(16, 4 + speed), 6);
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
    audio.engine(running && near && !t.silent, Math.abs(t.speed), t.view.p);
    if (near && dt > 0) wheels(dt);
    if (!near || smokeIn > 0) return;
    const pct = info.hp / info.maxHp;
    if (pct < 0.4 || t.flipped) {
      smokeIn = pct < 0.2 || t.flipped ? 0.09 : 0.22;
      fx.smoke(truckPoint(t.view, [0, 1.15, -1.9], point));
    }
  }

  /** Squat, dive and lean from the change of the velocity; soft ground rattles the body. */
  function suspension(dt) {
    if (dt <= 0) return;
    const v = t.view, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), k = 1 / Math.max(dt, 0.008);
    const ax = clamp((t.v[0] - lastV[0]) * k, -40, 40), ay = clamp((t.v[1] - lastV[1]) * k, -60, 60), az = clamp((t.v[2] - lastV[2]) * k, -40, 40);
    for (let i = 0; i < 3; i++) lastV[i] = t.v[i];
    const forward = ax * fx + az * fz, side = ax * -fz + az * fx, rough = SOFT.has(ground()) ? Math.min(1, Math.abs(t.speed) / 14) : 0;
    goal.pitch = clamp(forward * 0.0032, -0.045, 0.04); goal.roll = clamp(side * 0.0042, -0.055, 0.055);
    // Riders of a truck simulated elsewhere feel its crashes too.
    if (!t.own && crashCool <= 0 && Math.abs(forward) > 32 && Math.abs(t.speed) > 3) { crashCool = 0.4; t.onContact?.('crash', Math.abs(forward) * 0.2); }
    susV.y -= ay * 0.012 * dt * 10;
    if (rough) { susV.y += (Math.random() - 0.5) * rough * dt * 14; susV.roll += (Math.random() - 0.5) * rough * dt * 7; susV.pitch += (Math.random() - 0.5) * rough * dt * 5; }
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.01) {
      const h = Math.min(left, 0.01);
      for (const n in sus) { susV[n] += ((goal[n] - sus[n]) * 150 - susV[n] * 11) * h; sus[n] = clamp(sus[n] + susV[n] * h, -0.09, 0.09); }
    }
    if (t.flipped) sus.y = sus.pitch = sus.roll = 0;
    v.p[1] += sus.y; v.pitch += sus.pitch; v.roll += sus.roll;
  }
  const ground = () => (world.map.waterLevel != null && t.view.p[1] < world.map.waterLevel - 0.1 ? 'water' : world.map.groundType(t.view.p[0], t.view.p[2]));

  /** What the wheels leave behind: spray, tyre smoke and tracks. */
  function wheels(dt) {
    const v = t.view, fxDir = -Math.sin(v.yaw), fzDir = -Math.cos(v.yaw);
    const forward = t.v[0] * fxDir + t.v[2] * fzDir, slip = t.v[0] * -fzDir + t.v[2] * fxDir, speed = Math.abs(forward) + Math.abs(slip);
    const kind = ground(), soft = SOFT.has(kind), down = !t.flipped && (t.own ? sim.ground : Math.abs(t.v[1]) < 2);
    look.slip = slip;
    const skidding = Math.abs(slip) > 2.4 || t.own && sim.drift > 0.4;
    if (skidding && down && !soft && speed > 5) squeal(speed, dt); else squealIn = 0;
    rotateByPose(v, UP, up);
    for (let i = 0; i < 4; i++) {
      const w = tracks[i];
      truckPoint(v, WHEELS[i], point);
      point[1] += 0.015 - sus.y;
      const marks = down && speed > 1.5 && kind !== 'water' && (soft ? i < 2 : skidding && i < 2);
      if (!marks) w.on = false;
      else if (!w.on || Math.hypot(point[0] - w.p[0], point[2] - w.p[2]) > 4) { w.on = true; for (let j = 0; j < 3; j++) w.p[j] = point[j]; }
      else if (Math.hypot(point[0] - w.p[0], point[2] - w.p[2]) > TRACK_STEP) {
        fx.skid(w.p, point, up, TRACK_WIDTH, kind, soft ? 0.45 + (skidding ? 0.3 : 0) : 0.35 + Math.min(0.4, Math.abs(slip) * 0.06));
        for (let j = 0; j < 3; j++) w.p[j] = point[j];
      }
      if (!down || i > 1 && !skidding && kind !== 'water') continue;
      const strength = soft ? clamp((speed - 4) / 12, 0, 1) + (skidding ? 0.35 : 0) : skidding ? 0.7 : 0;
      w.spray += strength * dt * 40;
      if (w.spray < 1) continue;
      w.spray = Math.random() * 0.4;
      throwBack[0] = -t.v[0] * 0.12 + fzDir * slip * -0.35; throwBack[1] = strength * 1.4; throwBack[2] = -t.v[2] * 0.12 - fxDir * slip * -0.35;
      point[1] += 0.12;
      fx.spray(point, throwBack, kind, Math.min(1, strength));
    }
  }
  let squealIn = 0;
  function squeal(speed, dt) {
    if ((squealIn -= dt) > 0) return;
    squealIn = 0.24;
    sfx('skid', { pos: t.view.p, vol: Math.min(0.7, speed / 24) });
  }
  return t;
}
export { copyPose };
