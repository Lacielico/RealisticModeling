// Camera and film finish, in this order: scene, soft corners, sunbeams, focus, glow, tone mapping, then grade, vignette and grain.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeSampler } from './samples.js';
import { U, FX } from './core.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const BEAMS = {
  uniforms: {
    tDiffuse: { value: null },
    uSun: { value: new THREE.Vector3() },
    uC: { value: new THREE.Color() },
    uK: { value: 0 },
    uDither: U.uDither,
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec3 uSun, uC; uniform float uK, uDither; varying vec2 vUv;
void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (uSun.z > 0.) { vec2 d = (uSun.xy - vUv) / 40. * .85; float n = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))) + uDither); vec2 p = vUv + d * n; float s = 0., w = 1.; for (int i = 0; i < 40; i++) { vec3 q = texture2D(tDiffuse, clamp(p, 0., 1.)).rgb; s += smoothstep(.7, 2.2, dot(q, vec3(.3, .5, .2))) * w; w *= .955; p += d; } c += uC * (s / 40.) * uK * uSun.z; } gl_FragColor = vec4(c, 1.); }`,
};
const LAST = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: U.uTime,
    uPx: { value: new THREE.Vector2() },
    uContrast: { value: 0.5 },
    uSharp: { value: 0.18 },
    uGrain: { value: 0.007 },
    uExact: { value: 0 },
    uPull: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uTime, uContrast, uSharp, uGrain, uExact, uPull; varying vec2 vUv;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb, b = vec3(0.); for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + .78; b += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * uPx).rgb; } c += clamp((c - b * .25) * uSharp, -.05, .05);
  if (uExact < .5) { float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, c * c * (3. - 2. * c), uContrast * .85); c = max(vec3(0.), mix(vec3(l), c, 1.22)); c *= mix(vec3(.985, 1., 1.03), vec3(1.025, 1.004, .965), smoothstep(.15, .75, l)); }
  // complementary colour: lean every colour a little toward one axis, dusty blue against gold. Past about 20 % greens and pinks turn muddy.
  if (uPull > 0.) { float l = dot(c, vec3(.2126, .7152, .0722)); vec3 k = c - l, ax = normalize(vec3(.62, .10, -.78)); c = max(vec3(0.), l + mix(k, ax * dot(k, ax) * 1.12, uPull) + ax * uPull * .10 * (smoothstep(.25, .85, l) - .45 * smoothstep(.45, .0, l)) * l); }
  vec2 v = vUv - .5; c *= 1. - dot(v, v) * (uExact < .5 ? .42 : .10);
  float g = h(gl_FragCoord.xy + fract(uTime) * 517.) + h(gl_FragCoord.yx + fract(uTime) * 311. + 9.) - 1.; c += g * (uGrain + 1. / 255.); gl_FragColor = vec4(c, 1.); }`,
};

export function makeFinish(renderer, scene, camera, plan, mood, T, focus) {
  const use = new Set(plan.techniques),
    size = renderer.getDrawingBufferSize(new THREE.Vector2()),
    css = renderer.getSize(new THREE.Vector2());
  let comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: T.samples }));
  comp.setPixelRatio(renderer.getPixelRatio());
  comp.setSize(css.x, css.y);
  comp.addPass(new RenderPass(scene, camera));
  if (use.has('ao') && focus.ao !== false) {
    const ao = new GTAOPass(scene, camera, size.x, size.y);
    ao.updateGtaoMaterial({ radius: focus.ao ?? 0.5, distanceExponent: 1, thickness: 1, scale: 1.1, samples: 16 });
    ao.blendIntensity = 0.85;
    // gaps one pixel wide between leaves come out fully black and show as pepper: a corner in daylight is never darker than this
    ao.pdMaterial.fragmentShader = ao.pdMaterial.fragmentShader.replace(
      'gl_FragColor = FRAGMENT_OUTPUT;',
      'gl_FragColor = vec4(max(denoised, vec3(.38)), 1.);',
    );
    // this pass draws everything with a plain material, so mist and simulated cloth would appear at their unmoved place: leave them out
    const hide = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = () => {
      hide();
      scene.traverse((o) => {
        if (o.userData.noAO || (o.isMesh && !o.isReflector && o.material.depthWrite === false)) o.visible = false;
      });
    };
    comp.addPass(ao);
    FX.softCorners = (on) => (ao.enabled = on);
  }
  let beams;
  if (use.has('volumetric') && mood.sun > 0.6 && focus.dome !== false) {
    beams = new ShaderPass(BEAMS);
    beams.uniforms.uC.value.set(mood.sunC);
    beams.uniforms.uK.value = 0.9;
    comp.addPass(beams);
    FX.sunbeams = (on) => (beams.enabled = on);
  }
  let dof;
  if (use.has('dof') && focus.dof) {
    dof = new BokehPass(scene, camera, { focus: focus.dist ?? 5, aperture: focus.dof, maxblur: 0.008 });
    comp.addPass(dof);
  }
  // many samples a frame: everything above is drawn again and again and averaged, everything below runs once on the average
  const many = T.passes > 1 ? makeSampler(renderer, size, T.passes) : null;
  let scenePass = comp;
  if (many) {
    scenePass.renderToScreen = false;
    comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }));
    comp.setPixelRatio(renderer.getPixelRatio());
    comp.setSize(css.x, css.y);
    comp.addPass(many.resolve);
  }
  comp.addPass(new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), plan.look.light === 'studio' ? 0.05 : 0.14, 0.6, 1.25));
  comp.addPass(new OutputPass());
  const last = new ShaderPass(LAST);
  last.uniforms.uContrast.value = plan.look.contrast;
  last.uniforms.uExact.value = plan.look.exactColour ? 1 : 0;
  if (use.has('complementary')) {
    FX.complementary = (on) => (last.uniforms.uPull.value = on ? 0.15 : 0);
    FX.complementary(true);
  }
  last.uniforms.uSharp.value = plan.look.sharp ? 0.3 : 0.18;
  last.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
  comp.addPass(last);
  const v = new THREE.Vector3(),
    f = new THREE.Vector3();
  return {
    many,
    render(done = true) {
      if (beams) {
        camera.getWorldDirection(f);
        v.copy(camera.position).addScaledVector(mood.dir, 1000).project(camera);
        const facing = f.dot(mood.dir),
          edge = Math.max(Math.abs(v.x), Math.abs(v.y));
        beams.uniforms.uSun.value.set(v.x / 2 + 0.5, v.y / 2 + 0.5, facing > 0 ? THREE.MathUtils.smoothstep(2.2 - edge, 0, 1.2) : 0);
      }
      if (dof && focus.at) dof.uniforms.focus.value = camera.position.distanceTo(focus.at);
      if (many) {
        scenePass.render();
        many.add(scenePass.readBuffer.texture);
        if (!done) return;
      }
      comp.render();
    },
    resize() {
      const s = renderer.getSize(new THREE.Vector2());
      comp.setSize(s.x, s.y);
      const d = renderer.getDrawingBufferSize(new THREE.Vector2());
      last.uniforms.uPx.value.set(1 / d.x, 1 / d.y);
      if (many) {
        scenePass.setSize(s.x, s.y);
        many.resize(d.x, d.y);
      }
    },
  };
}
