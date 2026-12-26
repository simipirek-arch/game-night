// A graphics card may refuse a shader that others take (too many textures, a driver bug). What was to be drawn with it would be
// missing altogether, so it gets the plain material of three.js with the same pictures instead: a simpler ground rather than none.
const LOG = 600; // characters of the driver's message

/** Watches gl for shaders that fail. update() gives everything under root that uses one a plain material. */
export function createPlainFallback(gl, root) {
  const broken = new Set(), plain = new Map(); // refused WebGLPrograms, material -> its replacement
  const watch = (ctx, program, vertex, fragment) => {
    broken.add(program);
    console.error('shader refused:', [ctx.getProgramInfoLog(program), ctx.getShaderInfoLog(vertex), ctx.getShaderInfoLog(fragment)].join(' ').trim().slice(0, LOG));
  };
  if (gl) gl.debug.onShaderError = watch;

  const uses = (material) => { for (const p of gl.properties.get(material).programs?.values() ?? []) if (broken.has(p.program)) return true; return false; };
  /** Without the changes of onBeforeCompile, which copy() leaves out. Materials that are nothing but a shader have no plain form. */
  const simpler = (material) => {
    if (material.isShaderMaterial || material.userData.plain) return material;
    if (!plain.has(material)) {
      const copy = new material.constructor().copy(material);
      copy.userData = { plain: true };
      plain.set(material, copy);
      console.warn(`plain material for ${material.customProgramCacheKey()}`);
    }
    return plain.get(material);
  };

  return {
    update() {
      if (!broken.size) return;
      root.traverse((o) => {
        if (Array.isArray(o.material)) o.material = o.material.map((m) => (uses(m) ? simpler(m) : m));
        else if (o.material && uses(o.material)) o.material = simpler(o.material);
      });
      broken.clear();
    },
    dispose() {
      if (gl?.debug.onShaderError === watch) gl.debug.onShaderError = null;
      plain.forEach((m) => m.dispose());
    },
  };
}
