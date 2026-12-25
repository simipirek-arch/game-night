// The equipment of the truck that somebody works with a key: the machine gun on the bed and the nitro. Both run on the client of whoever uses
// them; the server checks the shots and tells the others about the nitro. Their gauges are a small overlay of their own.
import { MOUNTED, UPGRADES } from '../../shared/defs.js';
import { clamp, lookDir } from './math.js';
import { flame } from './moods.js';
import { truckPoint } from './truck.js';

const { time: BURN, recharge: RECHARGE } = UPGRADES.nitro;
const PIPES = [[0.6, 0.38, 2.62], [-0.6, 0.38, 2.62]];
const PITCH_MIN = -0.6; // the gun does not reach lower

function gauge() {
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;left:50%;bottom:6.3rem;transform:translateX(-50%);width:21rem;padding:.35rem .7rem .5rem;border-radius:.35rem;background:rgb(24 16 11 / .92);border:.16rem solid var(--line);color:var(--cream);font:600 .85rem/1.3 var(--body);pointer-events:none;z-index:6;display:none;text-shadow:0 1px 2px #000';
  const head = document.createElement('div'), name = document.createElement('span'), note = document.createElement('span'), track = document.createElement('div'), bar = document.createElement('div');
  head.style.cssText = 'display:flex;justify-content:space-between;margin-bottom:.25rem'; note.style.cssText = 'opacity:.85;font-weight:500';
  track.style.cssText = 'height:.45rem;border-radius:.15rem;background:rgba(255,255,255,.18);overflow:hidden'; bar.style.cssText = 'height:100%;width:100%;transform-origin:left;border-radius:3px';
  head.append(name, note); track.append(bar); root.append(head, track); document.body.append(root);
  let last = '';
  return {
    show(label, text, pct, color) {
      const key = `${label}|${text}|${Math.round(pct * 100)}|${color}`;
      if (key === last) return;
      last = key;
      name.textContent = label; note.textContent = text; bar.style.transform = `scaleX(${clamp(pct, 0, 1).toFixed(2)})`; bar.style.background = color; root.style.display = 'block';
    },
    hide() { if (last) { last = ''; root.style.display = 'none'; } },
    remove() { root.remove(); },
  };
}

export function createTruckGear({ vehicle, shooting, actors, audio, sfx, fx, net, feel, hitmarker }) {
  const box = gauge(), at = [0, 0, 0], aim = [0, 0, 0], back = [0, 0, 0];
  let nitroUntil = -9, nitroReady = 0, heat = 0, hot = false, nextShot = 0, shotAt = -9, time = 0, flameIn = 0;

  return {
    get nitro() { return time < nitroUntil; },
    /** 0..1 for the camera. */
    get rush() { return clamp((nitroUntil - time) * 2, 0, 1); },
    /** Is the local player behind the machine gun? */
    manned: (me, R) => me?.seat === MOUNTED.seat && me.role === 'hunter' && me.st === 'alive' && !!R.truck.up.gun && !R.truck.flipped,
    /** Shift at the wheel. */
    tryNitro(R) {
      if (!R.truck.up.nitro || R.phase !== 'live' || vehicle.flipped || !vehicle.own) return;
      if (time < nitroReady) return;
      net.send({ t: 'nitro' });
      this.ignite();
    },
    /** Somebody (or this client) has switched the nitro on. */
    ignite() {
      if (time < nitroUntil) return;
      nitroUntil = time + BURN; nitroReady = nitroUntil + RECHARGE;
      audio.play('boom', { pos: vehicle.view.p, vol: 0.35, rate: 1.7 });
      sfx('whoosh', { pos: vehicle.view.p, vol: 0.9 });
    },
    /** A new round. */
    reset() { nitroUntil = -9; nitroReady = 0; heat = 0; hot = false; },
    /** The gunner's trigger, once per frame. */
    fire(on, body, eye, level, live, foresee) {
      if (!on || hot || time < nextShot) return;
      nextShot = Math.max(nextShot + 60 / MOUNTED.rpm, time - 0.05); shotAt = time;
      heat += MOUNTED.heat;
      if (heat >= 1) { heat = 1; hot = true; audio.play('empty', { vol: 0.8 }); fx.smoke(eye); }
      lookDir(body.yaw, Math.max(PITCH_MIN, body.pitch), aim);
      const hit = shooting.hitscan(MOUNTED.id, MOUNTED, eye, aim, MOUNTED.spread, true, foresee, level);
      sfx(MOUNTED.sound, { vol: 0.8 });
      vehicle.model.gunShot?.();
      feel.kick(MOUNTED.recoil[0], 0, (Math.random() - 0.5) * 0.3);
      if (hit && live) { hitmarker(hit); audio.play(hit === 'head' ? 'headshot' : 'hit', { vol: 0.6 }); }
    },
    update(dt, me, R, body) {
      time += dt;
      if (time - shotAt > MOUNTED.rest) heat = Math.max(0, heat - MOUNTED.cool * dt);
      if (hot && heat <= MOUNTED.restart) hot = false;
      // The gun turns with whoever sits behind it.
      const id = R?.truck.up.gun ? R.truck.seats[MOUNTED.seat] : null, v = vehicle.view;
      if (id != null && vehicle.model.aimGun) {
        const mine = id === net.id, a = mine ? null : actors.get(id);
        if (mine) vehicle.model.aimGun(body.yaw - v.yaw, Math.max(PITCH_MIN, body.pitch)); else if (a) vehicle.model.aimGun(a.pos[3] - v.yaw, a.pitch ?? 0);
      }
      if (time < nitroUntil && !vehicle.flipped) {
        flameIn -= dt;
        while (flameIn <= 0) {
          flameIn += 0.016;
          const fxv = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          for (const p of PIPES) {
            truckPoint(v, p, at);
            back[0] = vehicle.v[0] + fxv * 7; back[1] = 0.6 + vehicle.v[1]; back[2] = vehicle.v[2] + fz * 7;
            flame(fx, at[0], at[1], at[2], back[0], back[1], back[2], 0.16 + Math.random() * 0.14, 0.42 + Math.random() * 0.3);
          }
        }
      }
      if (!me || me.st !== 'alive' || !R) box.hide();
      else if (me.seat === 0 && R.truck.up.nitro && !vehicle.flipped) {
        if (time < nitroUntil) box.show('NITRO', 'jede!', (nitroUntil - time) / BURN, '#ff9d2e');
        else if (time < nitroReady) box.show('NITRO', `${Math.ceil(nitroReady - time)} s`, 1 - (nitroReady - time) / RECHARGE, '#7f8b97');
        else box.show('NITRO', 'Shift', 1, '#42b8ff');
      } else if (this.manned(me, R)) box.show('KULOMET', hot ? 'přehřátý!' : 'LMB', heat, hot ? '#ff4a2e' : heat > 0.7 ? '#ff9d2e' : '#ffd23d');
      else box.hide();
    },
    dispose() { box.remove(); },
  };
}
