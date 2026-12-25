// Reactions to server events: feed, sounds, effects and what they do to the local player.
import { ANIMALS, F, WEAPONS, weaponDef } from '../../shared/defs.js';
import { angleDiff } from './math.js';

const PREDICTED_MS = 900; // a hit marker already shown is not repeated for the server's confirmation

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

  const lastHit = new Map(); // actor -> last own hit, for the way it falls
  /** The dead animal flies away from the blow. */
  function tumble(e) {
    const from = e.by != null ? where(e.by) : null, a = actors.get(e.id);
    if (!a || isMe(e.id)) return;
    let v = null;
    if (from) { const x = a.pos[0] - from[0], z = a.pos[2] - from[2], l = Math.hypot(x, z) || 1; v = [x / l * 5, 3.5, z / l * 5]; }
    actors.die(e.id, { v, p: lastHit.get(e.id)?.p });
    lastHit.delete(e.id);
  }

  const SPECIES_VOICE = { alert: { rabbit: 'step_stone', duck: 'quack', boar: 'oink' }, warn: { wolf: 'growl', boar: 'oink' }, howl: { wolf: 'howl' }, charge: { boar: 'oink', wolf: 'growl' }, rage: { duck: 'quack', wolf: 'growl', bear: 'growl', boar: 'oink' }, steal: { rabbit: 'squeak' }, stun: { boar: 'clang' }, flee: { rabbit: 'squeak', duck: 'quack', wolf: 'growl' } };
  return {
    /** Wildlife changed its mind. */
    mood(e) {
      const a = actors.get(e.id);
      if (!a) return;
      game.moods.show(e.id, e.k);
      const voice = SPECIES_VOICE[e.k]?.[a.species];
      if (voice) sound(voice, e.id, 0.8);
      if (e.k === 'warn' && a.species === 'boar') { actors.trigger(e.id, 'attack'); fx.dig(a.pos, 3); }
      else if (e.k === 'howl') actors.trigger(e.id, 'special');
    },
    burn(e) {
      game.moods.burn(e.id, e.time);
      if (e.time <= 0) { const p = where(e.id); if (p) { fx.smoke(p); fx.splash([p[0], p[1] - 0.3, p[2]], 0.6); } } else if (isMe(e.id)) ui.toast('Hoříš! Skoč do vody, nebo utíkej.', 'error');
    },
    root(e) {
      if (e.p) fx.dust(e.p);
      sound('clang', e.id, 0.5);
      if (isMe(e.id)) { game.root(e.time, e.k); ui.toast(e.k === 'trap' ? 'Šlápl jsi do pasti!' : 'Jsi v síti!', 'error'); } else game.moods.show(e.id, 'stun');
    },
    gads(e) { game.gadgets.sync(e.s); },
    gad(e) { game.gadgets.change(e); },
    loot(e) { game.gadgets.loot(e, isMe(e.id)); if (e.k === 'haste' && isMe(e.id)) game.haste(e.n); },
    /** Somebody goes into the network of burrows: dust at both ends. */
    burrow(e) {
      const { burrows, heightAt } = game.world.map;
      for (const i of [e.from, e.to]) { const b = burrows?.[i]; if (b) { const p = [b.x, heightAt(b.x, b.z) + 0.2, b.z]; fx.dig(p, 6); audio.play('dig', { pos: p }); } }
      if (!isMe(e.id)) return;
      game.root(e.time, 'burrow');
      game.zone?.started(performance.now());
      ui.toast(`Norou: ${burrows?.[e.to]?.name ?? ''}`, 'info');
    },
    unburrow(e) { const p = where(e.id); if (p) { fx.dig([p[0], game.world.groundAt(p[0], p[2], p[1]), p[2]], 8); audio.play('dig', { pos: p }); } },
    nitro(e) { if (!isMe(e.by)) game.gear.ignite(); },
    pull(e) {
      const a = where(e.by), from = a && [a[0], a[1] - 0.3, a[2]], b = where(e.id);
      if (from && b) fx.tracer(from, [b[0], b[1], b[2]]);
      sound('hit', e.id);
    },
    shot(e) { if (!isMe(e.id)) shooting.remote(e, weaponDef(e.w)); },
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
        audio.play('hurt'); fx.shake(Math.min(0.6, 0.1 + e.amt / 130));
        const from = e.by != null && !isMe(e.by) && e.part !== 'burn' && where(e.by);
        game.hurt(e.amt, from || null);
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
      lastHit.set(e.id, { p: e.p, amt: e.amt });
      const shown = game.predicted.get(e.id);
      if (shown && performance.now() - shown < PREDICTED_MS) return;
      if (e.p) { mark(e.p); game.damageNumber(e.p, e.amt, e.part === 'head' ? 'head' : 'hit'); }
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
      if (isMe(e.id)) game.killedBy(e.by, e.w);
      const pos = where(e.id), species = victim?.role === 'animal' ? victim.species : actors.get(e.id)?.species;
      if (pos && species) { if (ANIMALS[species].fly) fx.feathers(pos); if (!isMe(e.id)) audio.play(VOICES[species] ?? 'squeak', { pos }); }
      if (isMe(e.by) && !isMe(e.id)) {
        const last = lastHit.get(e.id);
        if (pos && last) { at[1] += 0.3; game.damageNumber(at, last.amt, 'kill'); }
      }
      tumble(e);
      if (isMe(e.by)) { ui.hitmarker('kill'); game.sfx('kill_confirm', { vol: 0.8 }); ui.popup(victim ? `Ulovil jsi: ${victim.name}` : `Ulovil jsi: ${e.name}`); }
    },
    revive(e) {
      sound('revive', e.id);
      if (isMe(e.id)) ui.toast(e.by === e.id ? 'Zvedl ses na nohy!' : `${nameOf(e.by)} tě zvedl na nohy.`, 'info');
    },
    proj(e) {
      projectiles.launch(e.id, e.w, e.o, e.v);
      if (isMe(e.by)) return;
      actors.trigger(e.by, 'shoot');
      const w = WEAPONS[e.w]; // the pitchfork is not among them
      sound(!w || w.cat === 'výbušniny' ? 'throw' : `shot_${e.w}`, e.by, w?.silent ? 0.35 : 1);
    },
    poop(e) { projectiles.poop(e.id, e.o, e.v); },
    boom(e) {
      projectiles.remove(e.id);
      const floor = game.world.groundAt(e.p[0], e.p[2], e.p[1] + 0.3), c = game.camera.position;
      fx.explosion(e.p, e.r, floor);
      const near = 1 - Math.hypot(e.p[0] - c.x, e.p[1] - c.y, e.p[2] - c.z) / (e.r * 4.5);
      if (near > 0) game.feel.blast(c.x - e.p[0], c.z - e.p[2], game.body.yaw, near * near);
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
      if (game.solo) { if (isMe(e.id)) game.howl(e.time, true); return; }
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
      if (game.solo && !isMe(e.by)) { const who = player(e.by); if (who) ui.toast(`${who.name} prodal: ${ANIMALS[e.s].name} (+${e.pts} b.)`, 'info'); return; }
      if (game.me?.role === 'hunter') ui.popup(`+${e.pts} b. · ${ANIMALS[e.s].name} za ${e.money} $${e.half ? ' (mimo revír)' : ''}`);
      else ui.toast(`Lovci prodali: ${ANIMALS[e.s].name} (+${e.pts} b.)`, 'info');
    },
    eject() { audio.play('land', { pos: vehicle.view.p }); },
    stolen(e) { ui.toast(isMe(e.by) ? 'Ukradl jsi úlovek! Uteč a sežer ho.' : `${nameOf(e.by)} krade z korby!`, isMe(e.by) ? 'info' : 'error'); },
    eaten(e) { sound('bite', e.by); if (game.solo) { if (isMe(e.by)) ui.toast('Mňam! Plné zdraví a body navíc.', 'info'); return; } ui.toast(isMe(e.by) ? 'Mňam! Máš život navíc.' : actors.get(e.by)?.id >= 100 ? 'Vlk sežral ukradený úlovek.' : `${nameOf(e.by)} sežral úlovek a má život navíc.`, 'info'); },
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
      audio.play(e.kind.startsWith('sell') ? 'cash' : 'buy');
      if (e.kind === 'ammo') weapons.refill();
      else if (e.kind === 'weapon') game.equipWhenOwned(e.item);
      else if (e.kind === 'arm') game.arms.bought(e.item);
    },
    spot(e) {
      game.spot(e.id, e.time);
      ui.toast(isMe(e.id) ? 'Vedeš, a všichni teď vidí, kde jsi!' : `👑 ${nameOf(e.id)} vede. Teď je vidět i přes zdi!`, isMe(e.id) ? 'error' : 'info');
    },
    runover(e) { sound('truck_hit', e.id); },
    hold(e) { game.holdProgress(e); },
    chat(e) { ui.chat({ name: e.name, m: e.m, team: player(e.id)?.team }); },
    msg(e) { ui.toast(e.m, 'info'); },
  };
}
