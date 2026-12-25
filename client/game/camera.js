// Places the camera: first person, outside view of the truck, spectating, lying down.
import * as THREE from 'three';
import { DEG, clamp, damp, lookDir } from './math.js';

const CHASE = { back: 7.5, up: 1.7 };
const FOLLOW = { back: 4.2, up: 0.7 };

export function createCameraRig(world) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 700);
  camera.rotation.order = 'YXZ';
  const from = [0, 0, 0], dir = [0, 0, 0];
  let pull = 1;
  /** Moves the camera sideways and up by the shake, in metres. */
  function jolt(shake) {
    camera.translateX(shake.x); camera.translateY(shake.y);
    camera.updateMatrixWorld();
  }

  const rig = {
    camera,
    /** Horizontal field of view at 16:9 divided by the zoom; wider screens see more. */
    setFov(horizontal, zoom, extra) {
      const next = 2 * Math.atan(Math.tan(Math.min(150, horizontal + extra) * DEG / 2) / (16 / 9) / zoom) / DEG;
      if (Math.abs(next - camera.fov) > 0.005) { camera.fov = next; camera.updateProjectionMatrix(); }
    },
    /** Changes only the direction, for recoil that belongs to the frame already placed. */
    turn(yaw, pitch) { camera.rotation.x = pitch; camera.rotation.y = yaw; camera.updateMatrixWorld(); },
    setAspect(a) { camera.aspect = a; camera.updateProjectionMatrix(); },
    firstPerson(eye, yaw, pitch, roll, shake) {
      camera.position.set(eye[0], eye[1], eye[2]);
      camera.rotation.set(pitch, yaw, roll + shake.r);
      jolt(shake);
    },
    /** Looks at a point from behind, pulled in front of walls. */
    orbit(target, yaw, pitch, dt, shape, shake) {
      lookDir(yaw, clamp(pitch, -1.2, 0.6), dir);
      from[0] = target[0]; from[1] = target[1] + shape.up; from[2] = target[2];
      for (let i = 0; i < 3; i++) dir[i] = -dir[i];
      const hit = world.raycast(from, dir, shape.back + 0.3);
      const want = hit ? Math.max(0.4, hit.dist - 0.3) / shape.back : 1;
      pull = want < pull ? want : pull + (want - pull) * damp(5, dt); // in at once, out gently
      const d = shape.back * Math.min(1, pull);
      camera.position.set(from[0] + dir[0] * d, from[1] + dir[1] * d, from[2] + dir[2] * d);
      camera.rotation.set(clamp(pitch, -1.2, 0.6), yaw, shake.r);
      jolt(shake);
    },
    CHASE, FOLLOW,
  };
  return rig;
}

/** Free flight above the map when there is nobody to watch. */
export function createFreeCam(map) {
  const p = [0, 30, 0], d = [0, 0, 0];
  return {
    p,
    startAt(q) { p[0] = q[0]; p[1] = q[1] + 6; p[2] = q[2]; },
    update(input, yaw, pitch, dt) {
      lookDir(yaw, pitch, d);
      const speed = input.sprint ? 36 : 18;
      p[0] += (d[0] * input.forward + Math.cos(yaw) * input.right) * speed * dt;
      p[1] += (d[1] * input.forward + (input.jump ? 1 : 0) - (input.crouch ? 1 : 0)) * speed * dt;
      p[2] += (d[2] * input.forward - Math.sin(yaw) * input.right) * speed * dt;
      const lim = map.half - 1;
      p[0] = clamp(p[0], -lim, lim); p[2] = clamp(p[2], -lim, lim);
      p[1] = clamp(p[1], map.heightAt(p[0], p[2]) + 1, 90);
    },
  };
}
