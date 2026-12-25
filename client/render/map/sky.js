// Sky dome with clouds and sun glow, sun light with a following shadow camera, drifting snow or pollen.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';

export function createSky(env) {
  const geo = new THREE.SphereGeometry(100, 24, 16);
  const uniforms = { uTop: { value: new THREE.Color(env.sky[0]) }, uHor: { value: new THREE.Color(env.sky[1]) }, uFog: { value: new THREE.Color(env.fog[0]) }, uSun: { value: new THREE.Vector3(...env.sun).normalize() }, uSunC: { value: new THREE.Color(env.sunColor) }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uTop, uHor, uFog, uSun, uSunC; uniform float uTime; varying vec3 vD;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.1+3.)*.25 + vn(p*4.3+9.)*.15 + vn(p*9.1)*.1; }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
        vec3 c = mix(uHor, uTop, pow(smoothstep(0., .75, y), .7)); c = mix(uFog, c, smoothstep(-.02, .12, d.y));
        vec2 p = d.xz / (y + .16); float n = fbm(p * .85 + uTime * .006), n2 = fbm(p * .85 + uSun.xz * .22 + uTime * .006);
        float cl = smoothstep(.46, .74, n) * smoothstep(.03, .22, d.y); vec3 cc = mix(vec3(1.), uHor, .35) * (1. - clamp((n2 - n) * -1.4 + .1, 0., .35));
        c = mix(c, cc, cl * .8); c += uSunC * (pow(s, 6.) * .13 + pow(s, 60.) * .3) + uSunC * smoothstep(.9993, .9997, s) * 2.;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, update(t) { uniforms.uTime.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}

const RANGE = 48; // half size of the shadowed square
export function createSun(env) {
  const light = new THREE.DirectionalLight(env.sunColor, env.sunI), dir = new THREE.Vector3(...env.sun).normalize(), cam = light.shadow.camera;
  cam.left = cam.bottom = -RANGE; cam.right = cam.top = RANGE; cam.near = 1; cam.far = 240;
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.05;
  // Light space axes for snapping the shadow camera to whole texels
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right), p = new THREE.Vector3(), look = new THREE.Vector3();
  return {
    light,
    setQuality(q) { light.castShadow = q !== 'low'; const s = q === 'high' ? 2048 : 1024; if (light.shadow.mapSize.x !== s) { light.shadow.mapSize.set(s, s); light.shadow.map?.dispose(); light.shadow.map = null; } },
    update(camera) {
      camera.getWorldPosition(p); camera.getWorldDirection(look); look.y = 0;
      if (look.lengthSq() > 0.001) p.addScaledVector(look.normalize(), RANGE * 0.45);
      const t = (RANGE * 2) / light.shadow.mapSize.x, a = p.dot(right), b = p.dot(up), c = p.dot(dir);
      light.target.position.set(0, 0, 0).addScaledVector(right, Math.round(a / t) * t).addScaledVector(up, Math.round(b / t) * t).addScaledVector(dir, Math.round(c));
      light.position.copy(light.target.position).addScaledVector(dir, 120);
      light.target.updateMatrixWorld();
    },
    dispose() { light.shadow.map?.dispose(); light.dispose(); },
  };
}

/** Particles in a box that wraps around the camera. */
export function createAir(kind) {
  const n = kind === 'city' ? 900 : 260, B = 28, pos = new Float32Array(n * 3), r = rng(17);
  for (let i = 0; i < n * 3; i++) pos[i] = r() * B;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = kind === 'city';
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uB: { value: B }, uC: { value: new THREE.Color(snow ? 0xffffff : 0xffeaa0) }, uV: { value: new THREE.Vector3(snow ? 0.5 : 0.25, snow ? -1.1 : 0.12, 0.3) } },
    vertexShader: `uniform float uTime, uB; uniform vec3 uV; varying float vA; void main(){ vec3 p = position + uV * uTime; p.x += sin(uTime * .8 + position.y * 3.) * .4;
      p = mod(p - cameraPosition, uB) - uB * .5; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); vA = smoothstep(uB * .5, uB * .25, length(p)) * smoothstep(.6, 2., length(p)); gl_Position = projectionMatrix * v; gl_PointSize = ${snow ? '24.' : '22.'} / max(-v.z, .5) + 1.; }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uC, smoothstep(.5, .15, d) * vA * ${snow ? '.8' : '.55'}); 
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false;
  return { mesh, update(t) { mat.uniforms.uTime.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}
