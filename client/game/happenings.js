// The random events on this client: weather, light, sounds, marks and the things they put on the map (server/events.js decides, R tells).
import { AIRDROP, EVENTS, F } from '../../shared/defs.js';
import { createHappeningView } from '../render/happenings.js';
import { HEAD, TRUCK_LIGHT, setTorch } from '../render/torch.js';
import { truckPoint } from './truck.js';

const SOUND_SPEED = 343, UP = [0, 1, 0];
const VOICES = /^(quack|growl|oink|squeak|howl|roar|hurt|horn|bite|down|jump)$/;
const GLOW = { wolf: [1, 0.86, 0.3], bear: [1, 0.62, 0.25], boar: [1, 0.45, 0.25], rabbit: [1, 0.4, 0.36], duck: [0.65, 1, 0.5] };

/** Parts of game.js; mods = what steps of the own body get, state.solo = everybody for himself. */
export function createHappenings({ map, scene, camera, mapView, fx, actors, vehicle, audio, ui, net, mods, state }) {
  const view = createHappeningView(scene, map, fx), later = [], heard = new Set(), eye = [0, 0, 0], a3 = [0, 0, 0], dir = [0, 0, 0], play = audio.play;
  let shown, R = null, me = null, time = 0, farBolt = 4, glitter = 0, ping = 0, glint = 0, gold = null, weather = null, wasAnimal = false;
  const rule = () => EVENTS[R?.event?.id] ?? null;
  const from = (p) => Math.hypot(p[0] - camera.position.x, p[1] - camera.position.y, p[2] - camera.position.z);
  const after = (seconds, run) => later.push({ at: time + seconds, run });

  function setWeather(first) {
    weather = rule()?.weather ?? null; wasAnimal = me?.role === 'animal';
    mapView.setWeather?.({ kind: weather, vision: wasAnimal ? 1 : 0, ...(first && { t: 1 }) });
    audio.weather?.(weather === 'storm' ? (map.env.snow || map.id === 'city' ? 'blizzard' : 'rain') : weather === 'night' ? 'night' : null);
  }

  /** News from the server. */
  const events = {
    bolt(e) {
      view.begin();
      view.ring(e.id, e.p, e.time, time);
      audio.play('crackle', { pos: e.p, vol: 0.9 });
      if (me?.st === 'alive' && me.seat == null && from(e.p) < EVENTS.storm.radius + 2.2) ui.toast('Sem uhodí blesk, uteč z kruhu!', 'error');
    },
    strike(e) {
      view.unring(e.id); view.bolt(e.p); mapView.flash?.(1);
      fx.sparks(e.p, UP, 26, 9); fx.slam?.(e.p);
      const d = from(e.p);
      fx.shake(Math.max(0, 0.8 - d / 60));
      after(d / SOUND_SPEED, () => audio.play('thunder', { pos: e.p, vol: 1 }));
    },
    gold(e) { gold = e.p; },
    gift(e) {
      if (e.k === 'bang') { fx.explosion(e.p, 1.5); audio.play('boom', { pos: e.p, vol: 0.55, rate: 1.4 }); } else { for (let i = 0; i < 12; i++) view.giftGlint(e.p); audio.play('sparkle', { pos: e.p }); }
      if (e.id === net.id) { if (e.k === 'bang') ui.toast('Prásk! Tenhle dárek nebyl od Ježíška.', 'error'); else { ui.popup(e.k === 'money' ? `Dárek: +${e.n} $` : 'Dárek: zdraví'); audio.play(e.k === 'money' ? 'cash' : 'pickup'); } }
    },
    crate(e) {
      const d = R?.drops?.find((x) => x.id === e.drop), who = R?.players.find((p) => p.id === e.id);
      if (d) { for (let i = 0; i < 14; i++) view.giftGlint(d.p); audio.play('crate_open', { pos: d.p }); }
      if (e.id === net.id) ui.popup(`Bedna je tvoje: ${e.name}`);
      else if (who) ui.toast(`${who.name} má bednu ze shozu: ${e.name}`, who.team === me?.team && !state.solo ? 'info' : 'error');
    },
  };

  // Voices as after a sip of helium.
  audio.play = (name, options) => { const pitch = rule()?.pitch; play.call(audio, name, pitch && VOICES.test(name) ? { ...options, rate: (options?.rate ?? 1) * pitch } : options); };

  const nearDrop = (p, reach) => R?.drops?.find((d) => d.by == null && Math.hypot(d.p[0] - p[0], d.p[2] - p[2]) <= reach && Math.abs(d.p[1] - p[1]) < 3);
  const hold = { k: 'crate', id: 0, label: 'Otevíráš bednu' };

  /** Lamps on heads and cars, and what shines in the dark. */
  function night(on, amount) {
    const alive = me?.st === 'alive';
    setTorch(HEAD, camera, on && me?.role === 'hunter' && alive && (me.seat ?? 2) >= 2 ? 2.1 * amount : 0);
    const lamp = on && vehicle.ready && !vehicle.flipped, v = vehicle.view;
    if (lamp) { dir[0] = -Math.sin(v.yaw) * Math.cos(v.pitch); dir[1] = Math.sin(v.pitch) - 0.07; dir[2] = -Math.cos(v.yaw) * Math.cos(v.pitch); setTorch(TRUCK_LIGHT, camera, 3.2 * amount, truckPoint(v, [0, 0.8, -2.2], a3), dir, 32); } else setTorch(TRUCK_LIGHT, camera, 0);
    view.beginNight();
    if (on) {
      if (lamp) for (const s of [-0.72, 0.72]) { truckPoint(v, [s, 0.72, -2.52], a3); view.light(a3[0], a3[1], a3[2], 1, 0.95, 0.8, 0.34); view.cone(a3[0], a3[1], a3[2], dir, 1.2); }
      for (const a of actors.list.values()) {
        if (!a.visible || a.self || a.st !== 'alive' || a.flags & F.BURROW) continue;
        const p = actors.eye(a, eye), sin = Math.sin(a.pos[3]), cos = Math.cos(a.pos[3]);
        if (a.kind === 'hunter') {
          const c = Math.cos(a.pitch); dir[0] = -sin * c; dir[1] = Math.sin(a.pitch); dir[2] = -cos * c;
          view.cone(p[0] + dir[0] * 0.24, p[1] + 0.12, p[2] + dir[2] * 0.24, dir);
          view.light(p[0] + dir[0] * 0.24, p[1] + 0.12, p[2] + dir[2] * 0.24, 1, 0.93, 0.75, 0.2);
        } else { // eyes throw the light back only at those they look at
          const dx = camera.position.x - p[0], dz = camera.position.z - p[2], l = Math.hypot(dx, dz) || 1, face = (-sin * dx - cos * dz) / l;
          if (face < 0.15) continue;
          const g = GLOW[a.species] ?? GLOW.wolf, k = Math.min(1, (face - 0.15) * 2) * amount, size = 0.11 + a.spec.height * 0.05, bones = a.model.bones;
          for (const lid of [bones?.lidR, bones?.lidL]) if (lid) { const e = lid.matrixWorld.elements; view.light(e[12], e[13], e[14], g[0] * k, g[1] * k, g[2] * k, size); }
        }
      }
    }
    view.endNight();
  }

  return {
    events,
    get gravity() { return rule()?.gravity ?? 1; },
    get grip() { return rule()?.grip ?? 1; },
    /** For animals in the night: is this hunter close enough to be smelled? */
    scent: (a) => a.kind === 'hunter' && Math.hypot(a.pos[0] - camera.position.x, a.pos[2] - camera.position.z) < EVENTS.night.scent,
    get smells() { return weather === 'night' && me?.role === 'animal'; },
    /** New state of the server. */
    sync(next, player) {
      view.begin();
      const first = R === null, over = R && (R.round !== next.round || R.half !== next.half);
      R = next; me = player;
      if (over) { view.unring(); gold = null; later.length = 0; }
      if (R.event?.id !== shown || wasAnimal !== (me?.role === 'animal') && weather === 'night') { shown = R.event?.id; setWeather(first); }
      if (shown !== 'goldduck') gold = null;
      if (shown !== 'storm') view.unring();
      mods.gravity = rule()?.gravity ?? 1;
      view.gifts(R.gifts, R.giftsOpen);
    },
    /** What F does at a crate, or null. */
    find(player, p) {
      if (player.st !== 'alive' || player.seat != null || R?.phase !== 'live') return null;
      const d = nearDrop(p, 9);
      if (!d) return null;
      const wait = (d.land - net.now()) / 1000;
      if (wait > 0) return { prompt: `Bedna dopadne za ${Math.ceil(wait)} s`, press: null, hold: null };
      if (!nearDrop(p, AIRDROP.reach)) return null;
      hold.id = d.id;
      return { prompt: 'Podrž F – otevřít bednu', press: null, hold };
    },
    /** Marks for the compass and the map: mark(kind, x, z, name). */
    marks(mark) {
      for (const d of R?.drops ?? []) if (d.by == null) mark('drop', d.p[0], d.p[2], 'bedna');
      if (gold) mark('gold', gold[0], gold[2], 'zlatá kachna');
    },
    update(dt, now) {
      time = now; view.begin();
      for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= time) later.splice(i, 1)[0].run();
      camera.updateMatrixWorld();
      view.drops(R?.drops, net.now(), dt, camera);
      for (const d of R?.drops ?? []) if (net.now() - d.at > (AIRDROP.plane - 3.4) * 1000 && net.now() < d.land && !heard.has(d.at)) { heard.add(d.at); // the numbers of the crates start again in every round
        audio.play('plane', { pos: [d.p[0], d.p[1] + 40, d.p[2]], vol: 1 }); }
      if (weather === 'storm' && (farBolt -= dt) < 0) {
        farBolt = 5 + Math.random() * 8;
        const a = Math.random() * 6.283, d = 160 + Math.random() * 260, p = [camera.position.x + Math.cos(a) * d, 0, camera.position.z + Math.sin(a) * d];
        view.bolt(p, 0.5); mapView.flash?.(0.62 - d / 1100);
        after(d / SOUND_SPEED, () => audio.play('thunder_far', { vol: 0.9 - d / 700 }));
      }
      if ((glitter -= dt) < 0) {
        glitter = 0.045; ping -= 0.045;
        for (const a of actors.list.values()) if (a.gold && a.visible) { actors.eye(a, eye); view.glitter(eye); if (ping < 0 && from(eye) < 80) { ping = 1.5; audio.play('sparkle', { pos: eye, vol: 0.8 }); } }
      }
      if (R?.gifts && (glint -= dt) < 0) { glint = 0.16; const i = Math.floor(Math.random() * R.gifts.length); if (R.giftsOpen?.[i] !== '1' && from(R.gifts[i]) < 60) view.giftGlint(R.gifts[i]); }
      const amount = mapView.weatherAmount?.('night') ?? 0;
      night(amount > 0.02, amount);
      view.update(dt, time);
    },
    dispose() { audio.play = play; audio.weather?.(null); later.length = 0; setTorch(HEAD, camera, 0); setTorch(TRUCK_LIGHT, camera, 0); view.dispose(); },
  };
}
