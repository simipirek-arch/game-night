// Reactions to server events: feed, sounds, effects and what they do to the local player.
import { ANIMALS, F, WEAPONS } from '../../shared/defs.js';
import { angleDiff } from './math.js';

const PREDICTED_MS = 600; // a hit marker already shown is not repeated for the server's confirmation

/** Returns {[eventType]: handler}. */
export function createEvents(game, { ui, audio, net }) {
  const { actors, fx, projectiles, vehicle, weapons, shooting } = game;
  const at = [0, 0, 0];
  const isMe = (id) => id === net.id;
  const HOWL_DISTANCE = 45; // a farther howl is still heard, from the right direction
  const player = (id) => game.R?.players.find((p) => p.id === id);
  const nameOf = (id) => player(id)?.name ?? actors.nameOf(id);

  /** Where an actor is drawn; the camera for the local player. */
  function where(id) {
    if (isMe(id)) { const c = game.camera.position; at[0] = c.x; at[1] = c.y; at[2] = c.z; return at; }
    const a = actors.get(id);
    return a ? actors.eye(a, at) : null;
  }
  function sound(name, id, vol = 1) {
    if (isMe(id)) { audio.play(name, { vol: vol * 0.8 }); return; }
    const pos = where(id);
    if (pos) audio.play(name, { pos, vol });
  }

  const VOICES = { duck: 'quack', rabbit: 'squeak', wolf: 'growl', boar: 'oink', bear: 'growl' };

  return {
    shot(e) { if (!isMe(e.id)) shooting.remote(e, WEAPONS[e.w]); },
    reload(e) { if (!isMe(e.id)) { actors.trigger(e.id, 'reload'); sound('reload', e.id, 0.5); } },
    atk(e) {
      if (isMe(e.id)) return;
      actors.trigger(e.id, e.k === 'primary' ? 'attack' : e.k);
      const a = actors.get(e.id);
      if (e.k === 'kick') sound('kick', e.id, 0.7);
      else if (e.k === 'primary') sound('bite', e.id, 0.8);
      else if (e.k === 'special') { const s = { dive: 'dive', tough: 'tough', quake: 'growl' }[a?.spec.special?.type]; if (s) sound(s, e.id); }
      else if (a) sound(VOICES[a.species] ?? 'growl', e.id, 0.8);
    },
    dmg(e) {
      if (isMe(e.id)) {
        if (game.me) game.me.hp = e.hp;
        audio.play('hurt'); fx.shake(Math.min(0.8, 0.15 + e.amt / 100));
        const from = e.by != null && !isMe(e.by) && where(e.by);
        if (from) {
          const c = game.camera;
          ui.damageFrom(angleDiff(Math.atan2(c.position.x - from[0], c.position.z - from[2]), c.rotation.y));
        }
        return;
      }
      actors.flash(e.id);
      const tough = ((actors.get(e.id)?.flags ?? 0) & F.TOUGH) !== 0;
      const mark = (p) => { if (tough) { fx.impact(p, [0, 1, 0], 'metal'); audio.play('clang', { pos: p }); } else fx.blood(p); };
      if (!isMe(e.by)) { if (e.p) mark(e.p); return; }
      const shown = game.predicted.get(e.id);
      if (shown && performance.now() - shown < PREDICTED_MS) return;
      if (e.p) mark(e.p);
      ui.hitmarker(tough ? 'tough' : e.part === 'head' ? 'head' : 'hit');
      if (!tough) audio.play('hit', { vol: 0.7 });
    },
    down(e) {
      sound('down', e.id);
      const p = player(e.id);
      if (isMe(e.by)) ui.hitmarker('kill');
      if (p && !isMe(e.id) && p.team === game.me?.team) ui.toast(`${p.name} leží na zemi!`, 'error');
    },
    kill(e) {
      const victim = player(e.id), by = player(e.by);
      ui.kill({ by: e.byName ?? (e.by != null ? nameOf(e.by) : null), victim: e.name ?? nameOf(e.id), weapon: e.w, byTeam: by?.team, team: victim?.team });
      const pos = where(e.id), species = victim?.role === 'animal' ? victim.species : actors.get(e.id)?.species;
      if (pos && species) { if (ANIMALS[species].fly) fx.feathers(pos); if (!isMe(e.id)) audio.play(VOICES[species] ?? 'squeak', { pos }); }
      if (isMe(e.by)) { ui.hitmarker('kill'); audio.play('headshot', { vol: 0.8 }); ui.popup(victim ? `Ulovil jsi: ${victim.name}` : `Ulovil jsi: ${e.name}`); }
    },
    revive(e) {
      sound('revive', e.id);
      if (isMe(e.id)) ui.toast(`${nameOf(e.by)} tě zvedl na nohy.`, 'info');
    },
    proj(e) {
      projectiles.launch(e.id, e.w, e.o, e.v);
      if (isMe(e.by)) return;
      actors.trigger(e.by, 'shoot');
      sound(WEAPONS[e.w].cat === 'výbušniny' ? 'throw' : `shot_${e.w}`, e.by, WEAPONS[e.w].silent ? 0.35 : 1);
    },
    poop(e) { projectiles.poop(e.id, e.o, e.v); },
    boom(e) {
      projectiles.remove(e.id);
      fx.explosion(e.p, e.r);
      audio.play('boom', { pos: e.p, vol: Math.min(1, 0.4 + e.r / 10) });
    },
    stick(e) { projectiles.stick(e.id, e.p); },
    projend(e) { projectiles.remove(e.id); fx.dust(e.p); },
    push(e) { if (isMe(e.id)) { game.push(e.v); fx.shake(Math.min(0.6, Math.hypot(...e.v) * 0.03)); } },
    slow(e) { if (isMe(e.id)) { game.slow(e.time, e.k); fx.shake(0.8); ui.toast('Řev tě zpomalil!', 'error'); } },
    roar(e) { sound('roar', e.id); },
    specialend(e) { if (isMe(e.id)) game.endSpecial(); },
    howl(e) {
      if (isMe(e.id)) audio.play('howl');
      else {
        const p = where(e.id), c = game.camera.position;
        if (p) {
          const dx = p[0] - c.x, dz = p[2] - c.z, k = Math.min(1, HOWL_DISTANCE / (Math.hypot(dx, dz) || 1));
          audio.play('howl', { pos: [c.x + dx * k, p[1], c.z + dz * k] });
        }
      }
      if (game.me?.role === 'animal') game.howl(e.time, e.fast.includes(net.id));
      else ui.toast('Vlk vyje! Zvěř tě teď vidí i přes zdi.', 'error');
    },
    quake(e) {
      fx.quake(e.p, e.r);
      audio.play('quake', { pos: e.p });
    },
    quack(e) {
      actors.trigger(e.id, 'quack');
      const p = player(e.id);
      if (p?.role === 'animal' && p.species !== 'duck') sound(p.species === 'wolf' ? 'howl' : VOICES[p.species], e.id);
      else if (p?.seat === 0) { if (!isMe(e.id)) sound('horn', e.id); } else sound('quack', e.id);
    },
    spawn(e) {
      if (isMe(e.id)) game.place(e.p, e.yaw); else actors.teleport(e.id);
    },
    sold(e) {
      audio.play('cash');
      if (game.me?.role === 'hunter') ui.popup(`+${e.pts} b. · ${ANIMALS[e.s].name} za ${e.money} $`);
      else ui.toast(`Lovci prodali: ${ANIMALS[e.s].name} (+${e.pts} b.)`, 'info');
    },
    eject() { audio.play('land', { pos: vehicle.view.p }); },
    stolen(e) { ui.toast(isMe(e.by) ? 'Ukradl jsi úlovek! Uteč a sežer ho.' : `${nameOf(e.by)} krade z korby!`, isMe(e.by) ? 'info' : 'error'); },
    eaten(e) { sound('bite', e.by); ui.toast(isMe(e.by) ? 'Mňam! Máš život navíc.' : `${nameOf(e.by)} sežral úlovek a má život navíc.`, 'info'); },
    truckhit(e) {
      if (vehicle.own) vehicle.impulse(e.v);
      audio.play('truck_hit', { pos: vehicle.view.p, vol: Math.min(1, 0.3 + e.amt / 100) });
      if (game.me?.seat != null) fx.shake(Math.min(0.7, e.amt / 150));
      if (isMe(e.by) && e.amt > 0) ui.hitmarker('hit');
    },
    flip() { audio.play('flip', { pos: vehicle.view.p }); fx.explosion(vehicle.view.p, 2.5); ui.toast('Kachnomobil je na střeše!', 'error'); },
    righted() { audio.play('land', { pos: vehicle.view.p }); ui.toast('Kachnomobil je zase na kolech.', 'info'); },
    ammo(e) { if (isMe(e.id)) weapons.setLeft(e.left); },
    bought(e) {
      if (!isMe(e.id)) return;
      audio.play(e.kind === 'sell' ? 'cash' : 'buy');
      if (e.kind === 'ammo') weapons.refill();
      else if (e.kind === 'weapon') game.equipWhenOwned(e.item);
    },
    runover(e) { sound('truck_hit', e.id); },
    hold(e) { game.holdProgress(e); },
    chat(e) { ui.chat({ name: e.name, m: e.m, team: player(e.id)?.team }); },
    msg(e) { ui.toast(e.m, 'info'); },
  };
}
