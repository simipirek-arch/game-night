// Registry of the 30 weapon models, keyed by the ids of shared/defs.js.
import * as THREE from 'three';
import { Rig, memo } from '../rig.js';
import { setShown } from '../anim.js';
import { pistols } from './pistols.js';
import { automatics } from './automatics.js';
import { longguns } from './longguns.js';
import { heavy } from './heavy.js';
import { explosives } from './explosives.js';
import { newguns } from './newguns.js';
import { DETAILS } from './details.js';

/**
 * Fields: hold 'pistol'|'rifle'|'heavy'|'throw'; fore = left hand position, foreHand its shape ('cradle' by default);
 * sight = height of the sight line; muzzle; action = what moves on a shot; reload = animation; magOut = where the magazine leaves.
 */
export const GUNS = { ...pistols, ...automatics, ...longguns, ...heavy, ...newguns, ...explosives };

export const gunModel = memo((id) => {
  const rig = new Rig();
  GUNS[id].build(rig);
  DETAILS[id]?.(rig.on('root'));
  return rig.build();
});

const _nut = new THREE.Vector3(), _axis = new THREE.Vector3(0, 0, 1);
/** Stretches the crossbow string; pulled 0 = released, 1 = cocked. */
export function poseString(bones, pulled) {
  for (const bone of [bones.stringR, bones.stringL]) {
    _nut.set(0, 0.098, -0.297 + pulled * 0.267).sub(bone.position);
    bone.scale.set(1, 1, _nut.length());
    bone.quaternion.setFromUnitVectors(_axis, _nut.normalize());
  }
}

/** Single static geometry for third person, projectiles and the shop: spare shells hidden, string cocked. */
export const gunGeometry = memo((id) => {
  const model = gunModel(id), still = model.instance();
  if (still.bones.shell) setShown(still.bones.shell, false);
  if (still.bones.stringR) poseString(still.bones, 1);
  return model.bake(still);
});
