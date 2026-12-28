// Particles that look photographed: every one is a small round body with a size in metres, blurred by its distance from the focus.
// A blurred particle spreads the same light over a larger disc, so it gets fainter, never brighter. All movement repeats after 8 s.
import * as THREE from 'three';
import { U, FX } from './core.js';
import { rng } from './nature.js';

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const seeds = (g, count, seed) => {
  const r = rng(seed),
    a = new Float32Array(count * 4);
  for (let i = 0; i < a.length; i++) a[i] = r();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = count;
  return g;
};

/** Lens blur in one line of code. r: real radius, d: distance, focus and aperture in metres. Gives the radius to draw; light falls with (r / R) squared. */
const LENS =
  'uniform float uPix, uFocus, uLens; float lens(float r, float d){ return max(length(vec2(r, abs(d - uFocus) / uFocus * uLens)), d * uPix); }';

// v: metres a second. r: smallest and largest radius in metres. lit: how strongly it lights up toward the sun. turns: how often it is reborn in 8 s
const KINDS = {
  petals: { v: [0.45, -0.4, 0.2], turns: 1 },
  dust: { r: [0.0012, 0.004], c: '#ffeed2', v: [0.06, 0.02, 0.03], sway: 0.35, lit: 5, turns: 1, lens: 0.012, a: 1 },
  gold: { r: [0.0012, 0.0036], c: '#ffcf7a', v: [0.02, 0.035, 0.0], sway: 0.1, lit: 1, twinkle: 1, turns: 1, lens: 0.02, a: 3.5 },
  sand: { r: [0.0012, 0.003], c: '#e8c08a', v: [3.2, 0.12, 0.5], sway: 0.25, lit: 2.5, turns: 4, lens: 0.012, a: 0.8, low: 1 },
  snow: { r: [0.004, 0.012], c: '#ffffff', v: [0.35, -0.95, 0.12], sway: 0.35, lit: 0.6, turns: 1, lens: 0.022, a: 1.8 },
  fireflies: { r: [0.004, 0.007], c: '#d6ff6a', v: [0.05, 0.03, 0.04], sway: 0.9, lit: 0, glow: 9, turns: 1, lens: 0.03, a: 14, low: 0.45 },
  embers: { r: [0.002, 0.006], c: '#ff7a2a', v: [0.25, 0.9, 0.1], sway: 0.45, lit: 0, glow: 9, turns: 2, lens: 0.02, a: 14 },
  rain: { v: [0.5, -11, 0], turns: 8 },
};

/** Weather and air: petals, dust, snow, rain, sand, fireflies or embers in a box that follows the camera, so it never runs out. */
export function makeDrift(kind, count, seed, box = [16, 9, 16], mood = null) {
  const K = KINDS[kind],
    solid = kind === 'petals',
    rain = kind === 'rain',
    soft = !solid && !rain,
    life = 8 / K.turns,
    g = soft ? quad() : new THREE.InstancedBufferGeometry();
  if (!soft) {
    const s = rain ? new THREE.PlaneGeometry(0.0035, 0.42) : new THREE.CircleGeometry(0.034, 12).scale(0.8, 1.2, 1),
      P = s.attributes.position;
    if (solid) {
      for (let i = 0; i < P.count; i++) P.setZ(i, (P.getX(i) ** 2 + P.getY(i) ** 2) * 14);
      s.computeVertexNormals();
    }
    g.index = s.index;
    g.setAttribute('position', P);
  }
  seeds(g, count, seed);
  const f = (x) => Number(x).toFixed(5),
    v3 = (a) => `vec3(${a.map(f).join(',')})`,
    big = Math.min(...box);
  const m = new THREE.ShaderMaterial({
    transparent: !solid,
    depthWrite: solid,
    blending: K.glow ? THREE.AdditiveBlending : THREE.NormalBlending, // sparks make their own light, so they add to what is behind
    side: THREE.DoubleSide,
    uniforms: {
      uTime: U.uTime,
      uC: { value: new THREE.Color(K.c ?? (rain ? '#cfdcea' : '#f6d3d8')) },
      uL: { value: 1 },
      uPix: { value: 0.0009 },
      uFocus: { value: kind === 'gold' ? 4.6 : big < 4 ? 4 : 5 },
      uLens: { value: K.lens ?? 0 },
    },
    vertexShader: `attribute vec4 seed; uniform float uTime; varying float vA, vN, vR; varying vec2 q2; varying float vS; ${LENS} ${mood ? mood.air : 'const vec3 SUN = vec3(0., 1., 0.);'}
void main(){ const vec3 B = ${v3(box)}; float age = fract(uTime / ${f(life)} + seed.w) * ${f(life)}, k = age / ${f(life)}, w = uTime * .785398; vec3 p = seed.xyz * B + ${v3(K.v)} * (.7 + .6 * fract(seed.w * 7.3)) * age;
  ${rain ? '' : `p += vec3(sin(w * (1. + floor(seed.w * 3.)) + seed.y * 40.), sin(w * 2. + seed.x * 30.) * .4, cos(w * (1. + floor(seed.x * 3.)) + seed.z * 40.)) * ${f(K.sway ?? 0.35)};`}
  p = mod(p - cameraPosition, B) - B * .5 + cameraPosition; ${K.low ? `p.y = cameraPosition.y - 1.75 + pow(seed.y, 2.2) * ${f(K.low * 2.6)} + ${f(K.v[1])} * age;` : ''} vS = seed.x; vN = 1.; vR = 0.; q2 = position.xy; float life = smoothstep(0., .08, k) * smoothstep(1., .92, k);
  ${
    solid
      ? 'float a = w * (1. + floor(seed.w * 2.)) + seed.x * 40., b = w * 2. + seed.y * 40.; mat2 A = mat2(cos(a), -sin(a), sin(a), cos(a)), C = mat2(cos(b), -sin(b), sin(b), cos(b)); vec3 q = position; q.xy = A * q.xy; q.yz = C * q.yz; vN = abs((C * vec2(0., 1.)).y); vec4 v = viewMatrix * vec4(p + q * (.7 + seed.w * .6) * life, 1.); float d = -v.z; vA = 1.;'
      : rain
        ? 'vec3 side = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec4 v = viewMatrix * vec4(p + side * position.x + vec3(.045, 1., 0.) * position.y, 1.); float d = -v.z; vA = smoothstep(1.5, 5., d) * life;'
        : `vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, r = mix(${f(K.r[0])}, ${f(K.r[1])}, pow(fract(seed.w * 13.7), 2.)), R = lens(r, d); v.xy += position.xy * R; vR = clamp((R / r - 1.5) / 4., 0., 1.);
  float mu = max(dot(normalize(p - cameraPosition), SUN), 0.); vN = 1. + ${f(K.lit)} * pow(mu, 8.); ${K.twinkle ? 'vN *= .12 + 2.4 * pow(.5 + .5 * sin(w * (2. + floor(seed.x * 6.)) + seed.y * 50.), 10.);' : ''} ${K.glow ? `vN = ${f(K.glow)} * (.08 + .92 * pow(.5 + .5 * sin(w * (1. + floor(seed.x * 4.)) + seed.y * 50.), 3.));` : ''} vA = life * clamp(r * r / (R * R) * ${f(K.a)} * 1.6, 0., 1.);`
  }
  vA *= smoothstep(.25, .9, d) * smoothstep(B.z * .5, B.z * .34, d); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uC; uniform float uL; varying float vA, vN, vR, vS; varying vec2 q2; void main(){ float a = vA; ${solid ? 'if (vA < .5) discard; a = 1.; vec3 c = uC * uL * (.45 + .55 * vN);' : rain ? 'a *= .22; vec3 c = uC * uL;' : `float t = atan(q2.y, q2.x), l = length(q2) * (1. + ${kind === 'snow' ? '.09' : '0.'} * (1. - vR) * sin(t * 3. + vS * 40.) * sin(t * 2. - vS * 90.)); a *= mix(exp(-l * l * 2.6) - .07, smoothstep(1., .82, l) * (.8 + .35 * l * l), vR); if (a < .003) discard; vec3 c = uC * uL * vN;`} gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

// Where each particle starts, before the air moves it. age runs 0 to 1 over 8 s; anything that travels must fade at both ends (life)
const SHAPES = {
  // a thin twisted veil with loose dust around it
  veil: `float u = (seed.x - .5) * 24., k = (seed.y + fract(seed.z * 17.3) + fract(seed.w * 31.7)) / 1.5 - 1., a = u * .22 + .5 * sin(w + u * .1); p = vec3(u, 1.1 * sin(u * .3 + w) , 1.5 * sin(u * .19 - w)) + vec3(0., cos(a), sin(a)) * k * 2.6; if (seed.z > .80) p = (vec3(seed.x, seed.y, fract(seed.w * 57.)) - .5) * vec3(24., 11., 15.); swirl = .75;`,
  // a sea of points, each one riding the swell
  wave: `p = vec3((seed.x - .5) * 34., -1.7, 6. - seed.y * 30.); p.y += .55 * sin(p.x * .42 + w) + .38 * sin(p.z * .55 - w * 2. + p.x * .2) + .16 * sin(p.x * 1.3 + p.z * .9 + w * 2.); swirl = .22;`,
  globe: `float h = seed.x * 2. - 1., a = seed.y * 6.28318 + age * 1.1, s = sqrt(1. - h * h), l = 2.35 + pow(seed.z, 14.) * 1.8; p = vec3(cos(a) * s, h, sin(a) * s) * l; life = smoothstep(0., .12, age) * smoothstep(1., .88, age); swirl = .15;`,
  galaxy: `float l = .03 + pow(seed.x, 1.5) * 7.5, arm = floor(seed.y * 2.) * 3.14159, n = (fract(seed.z * 7.1) + fract(seed.w * 13.3) + fract(seed.y * 91.7)) / 1.5 - 1.; float a = arm - log(l + .3) * 2.3 + n * 1.05 + age * 1.3 / (.6 + l * .5); p = vec3(cos(a) * l, (seed.z + seed.w - 1.) * .75 * exp(-l * .45), sin(a) * l); life = smoothstep(0., .12, age) * smoothstep(1., .88, age); swirl = .12;`,
};

/** A whole scene of particles for a website background: 'veil', 'wave', 'globe' or 'galaxy'. colors: cool side, warm side, backdrop. */
export function makeField(shape, count, seed, { colors = ['#8fb6e8', '#ffd3a0', '#0a1220'], light = false } = {}) {
  const g = seeds(quad(), count, seed),
    [cool, warm, back] = colors.map((c) => new THREE.Color(c)),
    hand = new THREE.Vector4(0, 0, 0, 0),
    group = new THREE.Group();
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    // on a dark page light adds up; on a white page each particle has to cover instead
    blending: light ? THREE.NormalBlending : THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    uniforms: {
      uTime: U.uTime,
      uNoise: U.uNoise,
      uCool: { value: cool },
      uWarm: { value: warm },
      uHand: { value: hand },
      uAir: { value: 1 },
      uPix: { value: 0.0009 },
      uFocus: { value: 8 },
      uLens: { value: 0.05 },
    },
    vertexShader: `attribute vec4 seed; uniform float uTime, uAir; uniform vec3 uCool, uWarm; uniform vec4 uHand; varying vec2 q; varying vec3 c; varying float al, bl; ${LENS}
${U.noise}
// air never piles up or thins out: take the curl of a noise field instead of the noise itself
vec3 pot(vec3 x){ return vec3(vnoise(x), vnoise(x + 11.3), vnoise(x + 23.7)); }
vec3 curl(vec3 x){ const float e = .22; vec3 a = pot(x + vec3(e, 0., 0.)) - pot(x - vec3(e, 0., 0.)), b = pot(x + vec3(0., e, 0.)) - pot(x - vec3(0., e, 0.)), d = pot(x + vec3(0., 0., e)) - pot(x - vec3(0., 0., e)); return vec3(b.z - d.y, d.x - a.z, a.y - b.x) / (2. * e); }
void main(){ float w = uTime * .785398, age = fract(uTime / 8. + seed.w), life = 1., swirl = .5; vec3 p; ${SHAPES[shape]}
  vec3 loop = vec3(cos(w), sin(w), sin(w + 1.)) * .22, k1 = curl(p * .34 + 40. + loop); p += (k1 + .4 * curl(p * .95 + 70. - loop)) * swirl * uAir; // the noise moves on a circle, so it comes back after 8 s
  vec3 away = p - uHand.xyz; p += normalize(away + 1e-4) * uHand.w * exp(-dot(away, away) * .55);
  vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, r = .0045 + .016 * pow(fract(seed.w * 91.3), 7.), R = lens(r, d); q = position.xy; v.xy += q * R; bl = clamp((R / r - 1.5) / 3., 0., 1.);
  float warm = smoothstep(-.5, .7, k1.y * .8 + p.x * .05 + (fract(seed.x * 77.) - .5) * .5), beam = .35 + 1.5 * smoothstep(-.7, 1., dot(normalize(p + vec3(0., 0., 5.)), normalize(vec3(.6, .75, -.2)))); c = mix(uCool, uWarm, warm) * beam * (.35 + 1.3 * pow(fract(seed.y * 37.), 3.));
  al = life * clamp(r * r / (R * R) * 2.4, 0., 1.) * smoothstep(.5, 2.2, d) * exp(-max(d - 9., 0.) * .09); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 q; varying vec3 c; varying float al, bl; void main(){ float l = length(q), a = al * mix(exp(-l * l * 2.6) - .07, smoothstep(1., .86, l) * (.75 + .4 * l * l), bl); if (a < .0015) discard; gl_FragColor = vec4(c * ${light ? '1.' : '1.9'}, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const field = new THREE.Mesh(g, m);
  field.frustumCulled = false;
  field.renderOrder = 2;
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: { uB: { value: back }, uW: { value: warm }, uC: { value: cool } },
      vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = vec4(q, 1., 1.); }',
      fragmentShader: `uniform vec3 uB, uW, uC; varying vec2 q; void main(){ vec2 a = q - vec2(.45, .55), b = q + vec2(.7, .5); vec3 c = uB * ${light ? '(1.02 - .10 * dot(q, q))' : '(.75 - .22 * dot(q, q)) + uW * .030 * exp(-dot(a, a) * 1.6) + uC * .035 * exp(-dot(b, b) * 1.1)'}; gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }),
  );
  wall.frustumCulled = false;
  wall.renderOrder = 1;
  group.add(wall, field);
  FX.particles = (on) => (field.visible = on);
  FX.swirlingAir = (on) => (m.uniforms.uAir.value = +on);
  FX.lensBlur = (on) => (m.uniforms.uLens.value = on ? 0.05 : 0);
  return { group, hand };
}
