import * as THREE from 'three';
import { ANIMALS, F } from '../../../shared/defs.js';
import { Actor } from './actor.js';
import { animalModel, BODY_Y } from './animals.js';
import { bodyMaterial, toughMaterial } from './materials.js';
import { clamp, damp, lerp, plateau, pulse, setShown } from './anim.js';
import { memo } from './rig.js';

// stride: metres per full step cycle; swing: leg amplitude; hop: gallop with paired legs.
const GAIT = {
  duck: { stride: 0.75, swing: 0.7, bob: 0.03 },
  rabbit: { stride: 2.1, swing: 0.85, bob: 0.13, hop: true },
  wolf: { stride: 2.0, swing: 0.75, bob: 0.06, hop: true },
  boar: { stride: 1.5, swing: 0.7, bob: 0.05 },
  bear: { stride: 2.4, swing: 0.6, bob: 0.07 },
};
const LEGS = [['FR', 1, 0], ['FL', 1, 0.5], ['BL', -1, 0.12], ['BR', -1, 0.62]];
// Half-width of the lying body, so that it rests on the ground.
const LYING_Y = { duck: 0.2, rabbit: 0.17, wolf: 0.21, boar: 0.33, bear: 0.52 };

/** Lying on the right side with stiff legs, open mouth and crossed-out eyes. k = 0..1 blends in. */
function poseDead(bones, species, k) {
  const { body, head, jaw, tail } = bones;
  body.rotation.z = lerp(body.rotation.z, -Math.PI / 2, k);
  body.position.y = lerp(body.position.y, LYING_Y[species], k) + Math.sin(k * Math.PI) * 0.25;
  head.rotation.set(lerp(head.rotation.x, 0.35, k), 0, lerp(0, -0.12, k));
  jaw.rotation.x = lerp(jaw.rotation.x, -0.6, k);
  tail.rotation.x = lerp(tail.rotation.x, 0.5, k);
  for (const [side, end] of LEGS) {
    const leg = bones[`leg${side}`], knee = bones[`knee${side}`];
    if (!leg) continue;
    const upper = side.endsWith('L') ? 1 : 0;
    leg.rotation.set(lerp(leg.rotation.x, end * 0.35, k), 0, lerp(0, -upper * 0.3, k));
    knee.rotation.x = lerp(knee.rotation.x, 0.1, k);
  }
  if (bones.wingR) {
    bones.wingR.rotation.set(0, 0, lerp(bones.wingR.rotation.z, -1.3, k));
    bones.wingL.rotation.set(0, lerp(bones.wingL.rotation.y, 0.5, k), lerp(bones.wingL.rotation.z, -0.75, k));
    bones.tipL.rotation.z = lerp(bones.tipL.rotation.z, 0.9, k);
  }
  setShown(bones.eyes, k < 0.5);
  setShown(bones.deadEyes, k >= 0.5);
}

class Animal extends Actor {
  #phase = Math.random(); #time = Math.random() * 10;
  #run = 0; #air = 0; #crouch = 0; #dead = 0; #fly = 0; #rise = 0; #ability = 0; #pitch = 0; #tilt = 0; #dive = 0; #tough = 0;

  constructor(species, { color = null, name = '' } = {}) {
    const spec = ANIMALS[species];
    super(animalModel(`${species}|${color ?? ''}`), {
      name, color, headY: spec.eye, tagY: spec.height + 0.45,
      times: { attack: Math.min(spec.atk.cooldown * 0.9, 0.55), ability: { roar: 1.5, charge: 1.1, pounce: 0.7, leap: 0.7, poop: 0.5 }[spec.ability.type], special: { howl: 1.7, quake: 0.8, dive: 0.4, burrow: 0.3, tough: 0.6 }[spec.special.type], quack: 0.5, kick: 0.4, shoot: 0.2 },
    });
    this.species = species;
    this.gait = GAIT[species];
    setShown(this.bones.deadEyes, false);
  }

  animate({ dt, speed = 0, vy = 0, flags = F.GROUND, pitch = 0, dead = false }) {
    const { species, gait, bones } = this, { body, head, jaw, tail } = bones;
    const air = !(flags & F.GROUND), flying = species === 'duck' && air;
    this.#time += dt;
    this.#run = damp(this.#run, dead || air ? 0 : clamp(speed / ANIMALS[species].walk, 0, 1.5), 12, dt);
    this.#air = damp(this.#air, air && !flying ? 1 : 0, 12, dt);
    this.#fly = damp(this.#fly, flying && !dead ? 1 : 0, 10, dt);
    this.#crouch = damp(this.#crouch, flags & (F.CROUCH | F.SLIDE) ? 1 : 0, 12, dt);
    this.#pitch = damp(this.#pitch, clamp(pitch, -0.9, 0.9), 18, dt);
    this.#tilt = damp(this.#tilt, clamp(vy * 0.06, -0.55, 0.55), 10, dt);
    this.#dead = clamp(this.#dead + (dead ? dt * 2.6 : -1), 0, 1);
    const abilityTimer = this.timers.get('ability');
    this.#ability = damp(this.#ability, flags & F.ABILITY || plateau(abilityTimer, 0, 1, 0.15) > 0.5 ? 1 : 0, 14, dt);
    this.#phase = (this.#phase + (speed * dt) / (gait.stride * (0.6 + 0.4 * Math.min(this.#run, 1)))) % 1;

    const special = this.timers.get('special'), howling = species === 'wolf' ? plateau(special, 0, 1, 0.18) : 0;
    this.#dive = damp(this.#dive, species === 'duck' && flags & F.ABILITY ? 1 : 0, 16, dt);
    this.#tough = damp(this.#tough, flags & F.TOUGH ? 1 : 0, 12, dt);
    this.setSkin(flags & F.TOUGH ? toughMaterial : bodyMaterial);
    this.mesh.scale.setScalar(1 + this.#tough * (0.16 + Math.sin(this.#time * 9) * 0.025)); // puffs itself up

    const run = Math.min(this.#run, 1), angle = this.#phase * Math.PI * 2, attack = pulse(this.timers.get('attack'), 0.35);
    const roaring = species === 'bear' ? this.#ability : 0, swipe = species === 'bear' ? attack : 0;
    const slam = species === 'bear' && special > 0 && special < 0.42 ? 1.1 : 0; // up on the hind legs, then down with everything
    this.#rise = damp(this.#rise, Math.max(slam, special > 0 && !slam ? 0 : roaring + swipe * 0.45), 18, dt);
    const charge = species === 'boar' ? this.#ability : 0;
    const leap = species === 'wolf' || species === 'rabbit' ? Math.max(this.#air, this.#ability * 0.8) : this.#air;
    const quack = pulse(this.timers.get('quack'), 0.3);
    const height = BODY_Y[species];

    body.position.set(0, height + Math.abs(Math.sin(gait.hop ? angle / 2 : angle)) * gait.bob * run - this.#crouch * height * 0.3 + Math.sin(this.#time * 2.2) * 0.006, 0);
    body.rotation.set(
      (gait.hop ? Math.cos(angle) * 0.13 * run : 0) + this.#tilt * leap + this.#fly * (this.#tilt * 0.8 - Math.min(speed, 12) * 0.02) + this.#rise * 0.95 - charge * 0.1,
      0, gait.hop ? 0 : Math.sin(angle) * (species === 'duck' ? 0.14 : 0.045) * run,
    );
    if (this.#rise > 0.01) { // stand up around the hind feet
      body.position.y += this.#rise * 0.42;
      body.position.z += this.#rise * 0.35;
    }

    if (this.#dive > 0.01) body.rotation.x = lerp(body.rotation.x, Math.atan2(vy, Math.max(speed, 1)), this.#dive);
    body.rotation.x += howling * 0.22;

    head.rotation.set(howling * 0.75 + this.#pitch * 0.7 - body.rotation.x * 0.7 - charge * 0.45 + attack * (species === 'boar' ? 0.65 : 0.12) + roaring * 0.15 + quack * 0.3, 0, 0);
    head.rotation.z = roaring * Math.sin(this.#time * 32) * 0.05;
    head.position.z = this.#headZ() - (swipe ? 0 : attack * height * 0.28);
    jaw.rotation.x = -Math.max(attack * 0.75, roaring * 0.95, quack * 0.6, species === 'wolf' ? Math.max(this.#ability * 0.7, howling * 0.55) : 0, special > 0 && species === 'bear' ? 0.6 : 0) - 0.03;
    tail.rotation.set(-this.#air * 0.4 + run * 0.35, Math.sin(this.#time * (4 + run * 8)) * 0.25, 0);
    if (species === 'duck') tail.rotation.x += this.#ability * Math.sin(this.#time * 40) * 0.5;
    if (bones.earR) {
      const back = run * 0.55 + leap * 0.5 + charge * 0.5, twitch = Math.max(0, Math.sin(this.#time * 1.7) - 0.93) * 4;
      bones.earR.rotation.x = back + twitch;
      bones.earL.rotation.x = back;
    }
    this.#poseLegs(angle, run, leap, swipe);
    if (bones.wingR) this.#poseWings(run, attack);
    if (this.#dead > 0 || dead) poseDead(bones, species, this.#dead);
    else { setShown(bones.eyes, true); setShown(bones.deadEyes, false); }
  }

  #headZ() { return (this.headZ ??= this.bones.head.position.z); }

  #poseLegs(angle, run, leap, swipe) {
    const { bones, gait } = this, crouch = this.#crouch, rise = this.#rise;
    for (const [side, end, offset] of LEGS) {
      const leg = bones[`leg${side}`], knee = bones[`knee${side}`];
      if (!leg) continue;
      const a = angle + (gait.hop ? (end > 0 ? 0 : Math.PI * 0.85) + (side.endsWith('L') ? 0.5 : 0) : offset * Math.PI * 2);
      let hip = Math.sin(a) * gait.swing * run, bend = Math.max(0, Math.cos(a)) * 1.1 * run;
      hip = lerp(hip, end * 1.05, leap); bend = lerp(bend, end > 0 ? 0.25 : -0.3, leap); // stretched out in a jump
      hip += end * crouch * -0.5; bend += end * crouch * 0.95;
      if (end > 0) { // front paws in the air
        hip = lerp(hip, 0.75, clamp(rise, 0, 1)); bend = lerp(bend, -0.5, clamp(rise, 0, 1));
        if (side === 'FR') hip += swipe * 0.9;
      } else { hip -= rise * 0.95; bend += rise * 0.1; }
      leg.rotation.set(hip, side === 'FR' ? swipe * 0.6 : 0, 0);
      // Knees bend backwards at the front and hocks forwards at the back; the bend sign keeps the foot off the ground.
      knee.rotation.x = -bend;
      if (this.species === 'duck') { leg.rotation.x = lerp(leg.rotation.x, -1.2, this.#fly); knee.rotation.x = lerp(-leg.rotation.x * 0.6, -0.8, this.#fly); }
    }
  }

  #poseWings(run, attack) {
    const { wingR, wingL, tipR, tipL } = this.bones, fly = this.#fly * (1 - this.#dive * 0.75); // wings swept back in a dive
    const flap = this.#time * 19, beat = Math.sin(flap), flutter = (run * 0.18 + attack * 0.6) * Math.sin(this.#time * 26);
    for (const [wing, tip, s] of [[wingR, tipR, 1], [wingL, tipL, -1]]) {
      // Folded against the body on the ground, spread and beating in flight.
      wing.rotation.set(0, s * lerp(-0.95, 0, fly), s * lerp(-1.15 + flutter + attack * 0.6, beat * 0.75 + 0.12, fly));
      tip.rotation.z = s * lerp(0.0, Math.sin(flap - 0.9) * 0.6, fly);
    }
  }
}

export const createAnimal = (species, options) => new Animal(species, options);

// Big animals deflate a little, otherwise a single bear fills the whole truck bed.
const CARCASS_SCALE = { duck: 1, rabbit: 1, wolf: 0.95, boar: 0.88, bear: 0.76 };

const carcassGeometry = memo((species) => {
  const model = animalModel(`${species}|`), posed = model.instance(bodyMaterial);
  poseDead(posed.bones, species, 1);
  const geometry = model.bake(posed);
  posed.mesh.skeleton.dispose();
  geometry.scale(...Array(3).fill(CARCASS_SCALE[species]));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  geometry.computeBoundingSphere();
  return geometry;
});

/** Dead animal on its side; origin on the ground under its middle. All clones share one geometry. */
export function createCarcass(species) {
  const mesh = new THREE.Mesh(carcassGeometry(species), bodyMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
