// What F does right now: prompt text, action on press, action while held.
import { ANIMALS, TRUCK } from '../../shared/defs.js';
import { toTruckLocal } from './truck.js';

const REACH = 2.6, REVIVE_REACH = 2.4, RIGHT_REACH = 2.2, STEAL_REACH = 3;
const SEAT_LABELS = ['za volant', 'vedle řidiče', 'na korbu vlevo', 'na korbu vpravo'];

/** zone (client/game/zone.js) is optional: without it there are no burrows. */
export function createInteract({ vehicle, carcasses, actors, zone = null }) {
  const local = [0, 0, 0], seat = [0, 0, 0];
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const NONE = { prompt: null, press: null, hold: null };

  /** Distance from p to the truck's body. */
  function truckDistance(p) {
    toTruckLocal(vehicle.view, p, local);
    const x = Math.max(0, Math.abs(local[0]) - TRUCK.width / 2), z = Math.max(0, Math.abs(local[2]) - TRUCK.length / 2);
    const y = Math.max(0, local[1] - TRUCK.height, -local[1] - 1);
    return Math.hypot(x, y, z);
  }

  function nearestCarcass(p, where, reach) {
    let best = null, d = reach;
    for (const c of carcasses.list.values()) {
      if (c.where !== where) continue;
      const q = c.mesh.position, l = Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]);
      if (l < d) { d = l; best = c; }
    }
    return best;
  }

  /** Free seat closest to the point in front of the player, or -1. */
  function nearestSeat(p, yaw, seats, R) {
    const x = p[0] - Math.sin(yaw), z = p[2] - Math.cos(yaw);
    let best = -1, d = TRUCK.enterRange;
    for (let i = 0; i < seats.length; i++) {
      if (seats[i] != null && !(i === 0 && R.players.find((q) => q.id === seats[0])?.bot)) continue; // a bot gives up the wheel
      vehicle.seat(i, seat);
      const l = Math.hypot(seat[0] - x, seat[2] - z);
      if (l < d) { d = l; best = i; }
    }
    return best;
  }

  /** An animal at a burrow travels to the one it looks at. */
  function burrow(p, yaw) {
    const from = zone.at(p);
    if (from < 0) return NONE;
    const wait = zone.wait(performance.now()), to = wait > 0 ? null : zone.pick(from, p, yaw);
    if (wait > 0) return { prompt: `Nora se čistí ještě ${Math.ceil(wait)} s`, press: null, hold: null };
    if (!to) return { prompt: 'Nora: podívej se směrem, kam chceš', press: null, hold: null };
    return { prompt: `F – norou: ${to.name} (${Math.round(to.dist)} m)`, press: { a: 'burrow', to: to.i }, hold: null };
  }

  return {
    /** me = own row of R.players, p = feet position. Returns {prompt, press: message|null, hold: {k, id, label}|null}. */
    find(me, R, p, yaw) {
      if (me.st !== 'alive' || !p) return NONE;
      const truck = R.truck;
      if (me.seat != null) return { prompt: 'F – vystoupit', press: { a: 'exit' }, hold: null };
      const hunter = me.role === 'hunter';
      if (hunter) {
        for (const a of actors.list.values()) {
          if (a.st === 'down' && a.kind === 'hunter' && dist(a.pos, p) < REVIVE_REACH) {
            return { prompt: `Podrž F – oživit: ${a.name}`, press: null, hold: { k: 'revive', id: a.id, label: `Oživuješ: ${a.name}` } };
          }
        }
      }
      const reach = truck && vehicle.ready ? truckDistance(p) : Infinity;
      if (hunter && truck?.flipped && reach < RIGHT_REACH) {
        return { prompt: 'Podrž F – postavit auto na kola', press: null, hold: { k: 'right', id: undefined, label: 'Zvedáš auto' } };
      }
      const canCarry = me.carry == null && (hunter || ANIMALS[me.species].carry);
      if (canCarry) {
        const c = nearestCarcass(p, 'ground', REACH);
        if (c) return { prompt: `F – sebrat: ${ANIMALS[c.s].name}`, press: { a: 'pickup', id: c.id }, hold: null };
        if (!hunter && reach < STEAL_REACH) {
          const stolen = nearestCarcass(p, 'bed', 7);
          if (stolen) return { prompt: `F – ukrást z korby: ${ANIMALS[stolen.s].name}`, press: { a: 'steal', id: stolen.id }, hold: null };
        }
      }
      if (hunter && truck && !truck.flipped && reach < 1.8) {
        const i = nearestSeat(p, yaw, truck.seats, R);
        if (i >= 0) return { prompt: me.carry != null ? 'F – naložit a nasednout' : `F – nasednout ${SEAT_LABELS[i]}`, press: { a: 'enter', seat: i }, hold: null };
      }
      if (me.carry != null) return { prompt: 'G – hodit úlovek', press: { a: 'drop' }, hold: null };
      if (!hunter && zone) return burrow(p, yaw);
      return NONE;
    },
  };
}
