// Device check, light moods, sky and air. Everything else reads its settings from here.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uWind: { value: 0.35 },
  uWet: { value: 0 },
  uAge: { value: 0.35 },
  uGlow: { value: 1 },
  uCausK: { value: 1 },
  uShore: { value: 1 },
  uDither: { value: 0 }, // changes for every sample of a film frame, so dither patterns average away
  sample: 0, // which sample of the frame is being drawn
};
/** Switches for testing: FX.name(false) turns one effect off. scripts/effects.mjs uses them to prove that each one reaches the picture. */
export const FX = {};

/** Read the chip the browser really uses. A laptop with a strong card often gives the page the weak one. */
export function detect(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const strong = /nvidia|geforce|rtx|radeon (rx|pro)|\barc\b|apple m\d/i.test(chip) && !matchMedia('(pointer: coarse)').matches;
  return { chip, tier: strong ? 'high' : 'low' };
}

/** What each tier may spend. 'film' is for frame-by-frame rendering, where speed does not matter. */
export const TIERS = {
  low: {
    ratio: 1.25,
    shadow: 1024,
    grid: 160,
    drops: 25000,
    blades: 7000,
    leaves: 1300,
    trees: 26,
    kinds: 2,
    bits: 110,
    octaves: 3,
    post: false,
    mirror: 0.35,
    samples: 2,
  },
  high: {
    ratio: 1.75,
    shadow: 2048,
    grid: 288,
    drops: 70000,
    blades: 60000,
    leaves: 11000,
    trees: 60,
    kinds: 3,
    bits: 420,
    octaves: 5,
    post: true,
    mirror: 0.6,
    samples: 4,
  },
  film: {
    ratio: 1,
    shadow: 4096,
    grid: 384,
    drops: 120000,
    blades: 90000,
    leaves: 20000,
    trees: 90,
    kinds: 4,
    bits: 700,
    octaves: 6,
    post: true,
    mirror: 1,
    samples: 4,
  },
};

// elev and turn: sun position in degrees. sun: strength. fog: thickness per metre. Colours are ordinary web colours.
export const MOODS = {
  golden: {
    elev: 11,
    turn: -152,
    sunC: '#ffad60',
    sun: 6.2,
    top: '#3566a8',
    hor: '#eebd94',
    ground: '#5e5638',
    fogC: '#b7a7a6',
    fog: 0.0024,
    cloud: 0.55,
    env: 0.62,
    exposure: 0.92,
    lamps: 0.35,
  },
  day: {
    elev: 48,
    turn: -128,
    sunC: '#fff1dc',
    sun: 4.6,
    top: '#2f6fc0',
    hor: '#bcd6ea',
    ground: '#6d6a52',
    fogC: '#b4cde0',
    fog: 0.0024,
    cloud: 0.45,
    env: 0.85,
    exposure: 0.88,
    lamps: 0,
  },
  overcast: {
    elev: 55,
    turn: -120,
    sunC: '#f2f4f6',
    sun: 0.9,
    top: '#aebac4',
    hor: '#d8dde0',
    ground: '#6e6f68',
    fogC: '#c6ced3',
    fog: 0.006,
    cloud: 0.9,
    env: 1.15,
    exposure: 0.95,
    lamps: 0.1,
  },
  // blue hour has its own sky: no sun disc, one warm band low where the sun went, and weak light from high up
  bluehour: {
    elev: 55,
    turn: -150,
    sunC: '#7f95d8',
    sun: 0.22,
    top: '#0d2258',
    hor: '#4a69a8',
    ground: '#141a28',
    fogC: '#3d5486',
    fog: 0.006,
    cloud: 0.35,
    env: 0.8,
    exposure: 1.3,
    lamps: 1,
    disc: false,
    band: ['#ff9455', 196],
  },
  dusk: {
    elev: 3,
    turn: -160,
    sunC: '#ff9a7a',
    sun: 0.55,
    top: '#16264f',
    hor: '#8f86a8',
    ground: '#20242f',
    fogC: '#5a628a',
    fog: 0.0065,
    cloud: 0.5,
    env: 0.55,
    exposure: 1.2,
    lamps: 1,
  },
  night: {
    elev: 38,
    turn: -62,
    sunC: '#9db8ea',
    sun: 0.8,
    top: '#050a1a',
    hor: '#18223c',
    ground: '#0b0d12',
    fogC: '#1a2540',
    fog: 0.008,
    cloud: 0.35,
    env: 0.45,
    exposure: 1.35,
    lamps: 1.25,
  },
  cozy: {
    elev: 20,
    turn: -60,
    sunC: '#a9bdd6',
    sun: 0.25,
    top: '#26303f',
    hor: '#4a5566',
    ground: '#2a1d13',
    fogC: '#2f3540',
    fog: 0.006,
    cloud: 0.6,
    env: 0.35,
    exposure: 1.3,
    lamps: 1.15,
  },
  studio: {
    elev: 52,
    turn: -38,
    sunC: '#fff8ef',
    sun: 1.7,
    top: '#c9cdd2',
    hor: '#eceae6',
    ground: '#b9b5ae',
    fogC: '#e6e4e0',
    fog: 0,
    cloud: 0,
    env: 0.7,
    exposure: 0.95,
    lamps: 0,
  },
};

/**
 * Noise lives in one small repeating 3D texture. Working it out in the shader looks the same but makes pages start many times slower.
 * Each texel also holds its neighbours, so the shader blends them itself: the chip's own blending has only 256 steps, which turns bumps into little stairs.
 */
function noiseTexture(n = 32) {
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const v = Array.from({ length: n ** 3 }, r),
    at = (x, y, z) => THREE.DataUtils.toHalfFloat(v[(z % n) * n * n + (y % n) * n + (x % n)]),
    d = new Uint16Array(n ** 3 * 4);
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        d[i++] = at(x, y, z);
        d[i++] = at(x + 1, y, z);
        d[i++] = at(x, y + 1, z);
        d[i++] = at(x + 1, y + 1, z);
      }
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.needsUpdate = true;
  return t;
}
U.uNoise = { value: noiseTexture() };

export const NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
float vnoise(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); ivec3 k = ivec3(i) & 31; vec4 q = mix(texelFetch(uNoise, k, 0), texelFetch(uNoise, ivec3(k.xy, (k.z + 1) & 31), 0), f.z); vec2 h = mix(q.xz, q.yw, f.x); return mix(h.x, h.y, f.y); }
// stops adding octaves that are smaller than a pixel, which would only sparkle
float fbm(vec3 p, float px){ float s = 0., a = .5, t = 0.; for (int i = 0; i < OCT; i++) { float k = smoothstep(1.2, .4, px); s += a * mix(.5, vnoise(p), k); t += a; p = p * 2.03 + 17.1; px *= 2.03; a *= .5; } return s / t; }`;

const HASH = 'float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }';
const v3 = (c, k = 1) => {
  const q = new THREE.Color(c);
  return `vec3(${[q.r, q.g, q.b].map((x) => (x * k).toFixed(5)).join(',')})`;
};

// Heavy cloud in two layers. Each point is compared with the cloud a little nearer the moon, which gives lit edges and dark bellies.
const STORM = `if (d.y > .0) {
    vec2 q = d.xz / (d.y + .22), l = normalize(SUN.xz / (SUN.y + .22) - q + 1e-4) * .16;
    vec3 p = vec3(q * 1.5 + cloudMove, 5.); vec3 w = vec3(fbm(p * 1.1, .02), fbm(p * 1.1 + 9.2, .02), 0.) - .5;
    float n = fbm(p + w * 1.5, .012), m = fbm(p + vec3(l, 0.) + w * 1.5, .012), fine = fbm(p * 4.3 + w * 3., .03);
    float a = n + (fine - .5) * .30, thick = smoothstep(.36, .54, a), lit = clamp((a - m) * 6.5 + .36, 0., 1.);
    float near = pow(s, 9.), core = pow(s, 90.), rim = thick * (1. - thick) * 4.;
    vec3 belly = vec3(.0045, .0065, .014), top = vec3(.085, .110, .175);
    vec3 cl = mix(belly, top, lit * lit * (.25 + 1.5 * fine) * (.45 + .9 * smoothstep(-.4, .9, dot(d, SUN)))) + SUNC * (near * (.05 + .30 * lit) + core * .55 * lit + rim * (near * .34 + .012));
    vec3 gap = vec3(.006, .012, .034) + SUNC * (near * .06 + core * .5);
    c = mix(mix(gap, cl, thick), c, exp(-d.y * 13.) * .75);
  }`;

// The same cloud with two noise lookups instead of five, for weak devices.
const STORM_LIGHT = STORM.replace('vec3(fbm(p * 1.1, .02), fbm(p * 1.1 + 9.2, .02), 0.) - .5', 'vec3(0.)').replace(
  'fbm(p * 4.3 + w * 3., .03)',
  'clamp(n * 1.6 - .3, 0., 1.)',
);

/** Choose the mood once. The same sky colour then feeds the sky, the reflections, the shadows and the distance haze, so they always agree. */
export function setMood(look, tier, subject = '') {
  const m = { ...(MOODS[look.light] || MOODS.golden) };
  if (look.weather === 'rain') {
    m.fog = m.fog * 1.6 + 0.002;
    m.cloud = 0.95;
    m.sun *= 0.5;
    // a rainy night with a break in the cloud: the moon stands behind the subject and lights the cloud edges and roof tiles
    if (look.light === 'night' && subject === 'building') Object.assign(m, { storm: true, elev: 20, turn: 153, sun: 1.1, fog: 0.007 });
  }
  if (look.weather === 'fog') m.fog = m.fog * 3 + 0.004;
  if (look.weather === 'snow') {
    m.fog = m.fog * 0.8 + 0.0008;
    if (m.sun < 1.2 && m.lamps < 0.5) m.sun = 1.8;
    // snow throws light back at the sky, but at night there is little of it to throw
    const lit =
      Math.min(1, m.sun / 1.8 + 0.12) * (m.elev < 6 ? 0.6 : 1) * (look.light === 'night' ? 0.28 : look.light === 'bluehour' ? 0.6 : 1);
    m.ground = new THREE.Color('#c9d3de').multiplyScalar(lit);
    m.hor = new THREE.Color(m.hor).lerp(new THREE.Color('#dfe6ee').multiplyScalar(lit * 0.6 + 0.4 * lit * lit), 0.4);
  }
  U.uWind.value = look.wind;
  U.uWet.value = look.wet;
  U.uAge.value = look.age;
  const e = THREE.MathUtils.degToRad(m.elev),
    a = THREE.MathUtils.degToRad(m.turn);
  m.dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  // air: safe in every material. glsl: also has noise and clouds, and needs the uNoise uniform.
  m.air = /* glsl */ `
${HASH}
const vec3 SUN = vec3(${m.dir
    .toArray()
    .map((x) => x.toFixed(5))
    .join(',')}); const vec3 SUNC = ${v3(m.sunC)}; const float SUNK = ${m.sun.toFixed(3)};
vec3 skyBase(vec3 d){ float h = max(d.y, 0.), s = max(dot(d, SUN), 0.); vec3 c = mix(${v3(m.hor)}, ${v3(m.top)}, pow(h, .5)); ${m.band ? `{ float w = max(0., .5 + .5 * dot(normalize(d.xz + 1e-5), vec2(${Math.sin((m.band[1] * Math.PI) / 180).toFixed(4)}, ${Math.cos((m.band[1] * Math.PI) / 180).toFixed(4)}))); c = mix(c, ${v3(m.band[0])} * .95, exp(-h * 9.) * w * w * w * w * .85); }` : ''} return c + SUNC * SUNK * (pow(s, 6.) * .05 * (1. - h) + pow(s, 48.) * .10); }
// Aerial perspective: haze thins with height and turns warm toward the sun.
vec3 air(vec3 c, vec3 cam, vec3 p){ vec3 v = p - cam; float d = length(v); v /= max(d, 1e-3); const float H = .045; float y = v.y * d * H, f = ${m.fog.toFixed(6)} * d * exp(-max(cam.y, 0.) * H) * (abs(y) > 1e-3 ? (1. - exp(-y)) / y : 1.); return mix(c, ${v3(m.fogC)} + SUNC * SUNK * .07 * pow(max(dot(v, SUN), 0.), 6.), 1. - exp(-f)); }`;
  m.noise = `#define OCT ${TIERS[tier].octaves}\n${NOISE}`;
  m.glsl = /* glsl */ `${m.air}\n${m.noise}
vec2 cloudMove = vec2(0.);
vec3 skyColor(vec3 d){ vec3 c = skyBase(d); float s = max(dot(d, SUN), 0.);
${m.storm ? (tier === 'low' ? STORM_LIGHT : STORM) : `  if (d.y > .0) { vec3 p = vec3(d.xz / (d.y + .16) * 1.3, 3.); float n = fbm(p + fbm(p * 1.7, .0) * .6, .02), k = smoothstep(${(0.72 - m.cloud * 0.36).toFixed(3)}, ${(0.86 - m.cloud * 0.22).toFixed(3)}, n) * smoothstep(.01, .16, d.y) * ${Math.min(1, m.cloud * 1.4).toFixed(2)}; c = mix(c, ${v3(m.hor, 0.92)} * (.75 + n * .5) + SUNC * SUNK * .05 * pow(s, 3.), k * .85); }`}
  else c = mix(c, ${v3(m.ground)}, smoothstep(0., -.12, d.y));
  return c; }`;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vAirP;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvAirP = (inverse(viewMatrix) * mvPosition).xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vAirP;\n${m.air}\n#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = air(gl_FragColor.rgb, cameraPosition, vAirP);\n#endif';
  U.noise = m.noise;
  return m;
}

/** Sky dome, sun with shadows, and light from the whole sky including the ground bounce. */
export function lightScene(scene, renderer, mood, T, { reach = 30, center = [0, 0, 0], dome = true, softboxes = false } = {}) {
  scene.fog = new THREE.FogExp2(0xffffff, 0.001); // switches the air code on; its numbers come from setMood
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uNoise: U.uNoise, uSkyT: U.uTime },
    vertexShader:
      'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uSkyT;\n${mood.glsl}\nvoid main(){ cloudMove = vec2(.011, .004) * uSkyT; vec3 d = normalize(vD); vec3 c = skyColor(d); c += SUNC * SUNK * ${mood.disc === false ? '0.' : mood.sun > 0.6 ? '6.' : '3.'} * smoothstep(.99985, .99995, dot(d, SUN)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  const env = new THREE.Scene();
  env.add(sky);
  if (softboxes)
    for (const [x, y, z, w, h, k] of [
      [-5, 4, 3, 4, 5, 9],
      [5.5, 2.5, 1, 1.6, 6, 6],
      [0, 6, -2, 6, 2.5, 5],
      [-3, 1, -6, 1.2, 6, 4],
    ]) {
      const b = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.98, k * 0.94), side: THREE.DoubleSide, fog: false }),
      );
      b.position.set(x, y, z);
      b.lookAt(0, 0.8, 0);
      env.add(b);
    }
  const tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.015, 0.1, 100).texture;
  pm.dispose();
  renderer.toneMapping = tm;
  scene.environmentIntensity = mood.env;
  if (dome) scene.add(sky);
  const sun = new THREE.DirectionalLight(mood.sunC, mood.sun);
  sun.position
    .copy(mood.dir)
    .multiplyScalar(reach * 2.5)
    .add(new THREE.Vector3(...center));
  sun.target.position.set(...center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(T.shadow, T.shadow);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = reach / 900;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 6 });
  scene.add(sun, sun.target);
  return sun;
}
