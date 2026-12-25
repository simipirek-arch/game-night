// Light from a photographed sky for the PBR materials, until the map view brings its own (mapView.env).
// It is put on the MeshStandardMaterials themselves: scene.environment would also change the Lambert ones.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { HDRIS } from '../assets/manifest.js';

const SKIES = { city: 'city_snow_dusk', jungle: 'jungle_day', mountains: 'city_snow_dusk', dogpark: 'jungle_day', bay: 'jungle_day' };
const INTENSITY = { city: 0.45, jungle: 0.35, mountains: 0.5, dogpark: 0.4, bay: 0.4 };
const SEARCH_MS = 700; // materials of late models and new actors are picked up this often

/** Brings the sky of a map into the browser's cache. */
export function prefetchSky(mapId) {
  const sky = HDRIS[SKIES[mapId]];
  if (sky) fetch(`assets/${sky.file}`, { priority: 'low' }).catch(() => {});
}

/** Loads the sky of the map and lights the scene with it until mapView is disposed. Resolves when it is in place. */
export async function addEnvLight(gl, scene, mapView, mapId) {
  const sky = HDRIS[SKIES[mapId]];
  if (mapView.env || !sky) return;
  const lit = new Set();
  let target = null, timer = 0, gone = false;
  const dispose = mapView.dispose.bind(mapView);
  mapView.dispose = () => {
    gone = true;
    clearInterval(timer);
    // Some materials are shared by all matches: give them back as they were.
    for (const m of lit) { m.envMap = null; m.envMapIntensity = 1; m.needsUpdate = true; }
    lit.clear();
    target?.dispose();
    dispose();
  };

  const hdr = await new HDRLoader().loadAsync(`assets/${sky.file}`);
  if (!gone) {
    const pmrem = new THREE.PMREMGenerator(gl);
    target = pmrem.fromEquirectangular(hdr);
    pmrem.dispose();
    const light = (m) => {
      if (!m.isMeshStandardMaterial || m.envMap) return;
      m.envMap = target.texture;
      m.envMapIntensity = INTENSITY[mapId];
      m.needsUpdate = true;
      lit.add(m);
    };
    const apply = () => scene.traverse((o) => { if (Array.isArray(o.material)) o.material.forEach(light); else if (o.material) light(o.material); });
    apply();
    timer = setInterval(apply, SEARCH_MS);
  }
  hdr.dispose();
}
