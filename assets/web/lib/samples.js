// Film quality: draw one frame many times, each time a little different, and average in linear light. One loop gives smooth edges, motion blur,
// a trace of lens blur and soft sun shadows together. Far too slow for live pages.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { U } from './core.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Evenly spread numbers from 0 to 1. Random ones clump, so the same count looks noisier. */
export const spread = (i, base) => {
  let f = 1,
    r = 0;
  for (i++; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
};
const disc = (i, a, b) => {
  const r = Math.sqrt(spread(i, a)),
    t = spread(i, b) * Math.PI * 2;
  return [r * Math.cos(t), r * Math.sin(t)];
};

export function makeSampler(renderer, size, count) {
  if (!renderer.extensions.has('EXT_float_blend')) console.warn('This chip cannot add up 32-bit pictures; the average may be wrong.');
  const sum = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    }),
    // one glint a hundred times brighter than white would leave a hard, stair-stepped edge: hold bright samples back, undo it after averaging
    add = new THREE.ShaderMaterial({
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: { tNew: { value: null } },
      vertexShader: VERT,
      fragmentShader:
        'uniform sampler2D tNew; varying vec2 vUv; void main(){ vec3 c = max(texture2D(tNew, vUv).rgb, 0.); gl_FragColor = vec4(c / (1. + .22 * max(c.r, max(c.g, c.b))), 1.); }',
    }),
    quad = new FullScreenQuad(add),
    resolve = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, tSum: { value: null } },
      vertexShader: VERT,
      fragmentShader:
        'uniform sampler2D tSum; varying vec2 vUv; void main(){ vec4 s = texture2D(tSum, vUv); vec3 c = s.rgb / max(s.a, 1.); gl_FragColor = vec4(c / max(1. - .22 * max(c.r, max(c.g, c.b)), .004), 1.); }',
    }),
    right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    side = new THREE.Vector3(),
    high = new THREE.Vector3(),
    was = new THREE.Vector3();
  resolve.uniforms.tSum.value = sum.texture; // the pass copies its settings, and a copied picture would stay black
  return {
    count,
    resolve,
    /** Moment of sample i, for a shutter that is open for this part of a frame. Always later than the one before, so simulations stay right. */
    when: (t, i, open) => t + ((i + 0.5) / count - 0.5) * open,
    /** Move the camera a hair: inside the pixel, and over the lens while the focus stays still. Call after placing the camera. */
    aim(camera, i, { focus = 8, lens = 0.0007 } = {}) {
      const e = camera.projectionMatrix.elements,
        [lx, ly] = disc(i, 5, 7),
        dx = (lx * lens * focus) / e[0],
        dy = (ly * lens * focus) / e[0];
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(right, dx).addScaledVector(up, dy);
      e[8] += (-e[0] * dx) / focus + (2 * (spread(i, 2) - 0.5)) / size.x;
      e[9] += (-e[5] * dy) / focus + (2 * (spread(i, 3) - 0.5)) / size.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
      U.uDither.value = spread(i, 11);
      U.sample = i;
    },
    /** A point on the sun: far from the wall it hits, a shadow edge then turns soft by itself. */
    sun(light, dir, i, degrees = 0.65) {
      const [a, b] = disc(i, 13, 17),
        far = was
          .copy(light.userData.at ?? (light.userData.at = light.position.clone()))
          .sub(light.target.position)
          .length(),
        k = Math.tan(THREE.MathUtils.degToRad(degrees)) * far;
      side.crossVectors(dir, Math.abs(dir.y) > 0.95 ? right.set(1, 0, 0) : right.set(0, 1, 0)).normalize();
      high.crossVectors(side, dir);
      light.position
        .copy(light.userData.at)
        .addScaledVector(side, a * k)
        .addScaledVector(high, b * k);
    },
    add(texture) {
      const old = renderer.getRenderTarget(),
        clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(sum);
      if (U.sample === 0) {
        renderer.setClearColor(0, 0);
        renderer.clear();
      }
      add.uniforms.tNew.value = texture;
      quad.render(renderer);
      renderer.setRenderTarget(old);
      renderer.autoClear = clear;
    },
    resize: (x, y) => sum.setSize(x, y),
  };
}
