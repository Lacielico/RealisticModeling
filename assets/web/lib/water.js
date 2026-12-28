// Water: mirrors at low angles, clear when you look down, tinted by its real depth, with a soft foamy shore. Also used for puddles.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { U, FX } from './core.js';
import { SWELL, swellSize } from './life.js';

/**
 * land: optional {tex, size} height map in metres, which gives the depth. mode 'puddle' shows only in patches.
 * bend: draw what lies below first, then read it through the ripples (needs one more scene pass; off on weak devices, where the bed shows by blending).
 * ripples: a Ripples object. flow: a map from solveFlow(). fall: where a waterfall lands. From life.js and falls.js.
 */
export function makeWater(
  mood,
  {
    size = 200,
    level = 0,
    land = null,
    mode = 'lake',
    scale = 0.6,
    calm = 1,
    tint = '#1d4a4a',
    strength = 1,
    bend = false,
    ripples = null,
    flow = null,
    fall = null,
  } = {},
) {
  const w = Math.max(256, Math.round(innerWidth * scale * devicePixelRatio)),
    h = Math.max(256, Math.round(innerHeight * scale * devicePixelRatio));
  const mesh = new Reflector(new THREE.PlaneGeometry(size, size), {
    textureWidth: w,
    textureHeight: h,
    multisample: 2,
    clipBias: 0.0002,
    shader: {
      name: 'RealWater',
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null } },
      vertexShader:
        'uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vW; void main(){ vR = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, tLand; uniform float uTime, uWind, uLand, uCalm, uWet, uK; uniform vec3 uTint, uFall; uniform vec4 uOn, uRip, uCam; uniform sampler2D tRip, tFlow, tBed, tDeep; uniform float uFlow, projectionK, uSwell, uFoot; varying vec4 vR; varying vec3 vW;
${mood.glsl}
${SWELL}
vec2 fine(vec3 q, float px, float e){ float n = fbm(q, px); return vec2(fbm(q + vec3(e, 0., 0.), px) - n, fbm(q + vec3(0., e, 0.), px) - n) / e; }
float zAt(vec2 s){ float d = texture2D(tDeep, s).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
void main(){
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 p = vW.xz; float wind = .35 + uWind;
  float far = smoothstep(90., 8., dist);
  // the large waves are the same ones that lift the boats; their slope is worked out directly, so no normal map is needed
  vec2 sw = swellSlope(p, uTime) * wind * uSwell, g = vec2(0.), rs = vec2(0.); float lens = 0.; vec4 fm = vec4(0.); vec3 q = vec3(p * 1.5 + uTime * vec2(.10, .07), uTime * .22); float px = dist * .0016, e = .06, n0 = fbm(q, px);
  #ifdef FLOW
    // the current carries the fine ripples in two copies half a cycle apart; each fades out before it is stretched. 4 s divides an 8 s loop
    fm = texture2D(tFlow, p / uFlow + .5); vec2 fl = (fm.xy * 2. - 1.) * 1.2 * uOn.w; float pa = fract(uTime / 4. + n0), pb = fract(pa + .5), pk = abs(pa * 2. - 1.), run = length(fl); vec2 ea = p - fl * (pa - .5) * 4., eb = p - fl * (pb - .5) * 4.;
    g += mix(fine(vec3(ea * 1.5, 0.), px, e), fine(vec3(eb * 1.5 + 7.3, 0.), px, e), pk) * (.03 + .09 * smoothstep(.1, .7, run)) * far + fine(q, px, e) * .025 * wind * far;
    if (uFall.z > 0.) { vec2 fd = p - uFall.xy; float fr = length(fd), nf = exp(-fr * .16) * uOn.w; g += fd / (fr + .01) * sin(fr * 1.9 - uTime * 6.28318 * .75) * nf * .11; }
  #else
    g += (vec2(fbm(q + vec3(e, 0., 0.), px), fbm(q + vec3(0., e, 0.), px)) - n0) / e * .055 * wind * far;
  #endif
  #ifdef RIPPLES
    // simulated rings: the slope tilts the mirror, the curvature focuses light on the bed
    { vec2 ru = (p - uRip.xy) / uRip.z + .5; if (max(abs(ru.x - .5), abs(ru.y - .5)) < .49) { vec2 d = vec2(uRip.w, 0.); float a = texture2D(tRip, ru + d.xy).r, b = texture2D(tRip, ru - d.xy).r, c = texture2D(tRip, ru + d.yx).r, f = texture2D(tRip, ru - d.yx).r, h = texture2D(tRip, ru).r, k = 1. / (2. * uRip.z * uRip.w), n = uOn.z * smoothstep(26., 10., dist); rs = clamp(vec2(a - b, c - f) * k, -.3, .3) * n; lens = clamp((4. * h - a - b - c - f) * k * k * .35, -.3, .6) * n; } }
  #endif
  #ifdef PUDDLE
    g *= .22; vec2 rp = p * 2.2, ri = floor(rp); for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 c = ri + vec2(a, b); float r0 = h31(vec3(c, 1.)), t = fract(uTime * .8 + r0), r = length(rp - c - .2 - .6 * vec2(r0, h31(vec3(c, 2.)))); vec2 dir = normalize(rp - c - .5 + 1e-3); g += dir * sin((r - t * .9) * 34.) * smoothstep(.12, 0., abs(r - t * .9)) * (1. - t) * .10 * uWet * far; }
  #endif
  g = g / uCalm + rs + sw * far; vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(N, V), .02);
  float F = .02 + .98 * pow(1. - nv, 5.); F = mix(F, .55, smoothstep(.02, .0, V.y) * .3) * uOn.x;
  vec2 uv = vR.xy / vR.w + N.xz * (.045 + .10 / (1. + dist * .2)); vec3 R = min(texture2D(tDiffuse, uv).rgb, vec3(3., 2.4, 1.85)); // the mirrored sun disc would burn a white hole; the glint below draws the sparkle
  vec3 H = normalize(V + SUN); float spec = pow(max(dot(N, H), 0.), 900.) * 14. + pow(max(dot(N, H), 0.), 120.) * .5; vec3 glint = SUNC * SUNK * spec * smoothstep(0., .06, SUN.y);
  float depth = 3.; if (uLand > 0.) { vec2 t = p / uLand + .5; depth = max(0., vW.y - texture2D(tLand, t).r); }
  #ifdef PUDDLE
    float m = smoothstep(.505, .41, fbm(vec3(p.x, vW.y, p.y) * .45 + 5., .01)) * uK; float al = clamp(F * 2.2 + .10, 0., .92) * m; gl_FragColor = vec4(R + glint * m, al);
  #else
    F *= smoothstep(0., .02 + 3. * fwidth(depth), depth); /* no thin bright line along far shores */ vec3 foamC = skyBase(vec3(0., .6, .0)) * .9; foamC = mix(foamC, vec3(dot(foamC, vec3(.3, .55, .15))), .5) + mix(SUNC, vec3(1.), .4) * SUNK * .06; vec4 under = vec4(0.); float path = depth / max(V.y, .22);
    #ifdef BEND
      // look through the surface: the real bed, stems and fish, moved by the ripples. A sample in front of the water is refused, or the bank would smear in
      { float zw = 1. / gl_FragCoord.w; vec2 sp = gl_FragCoord.xy / uCam.zw; float z0 = zAt(sp); vec2 of = (sw * far + rs * .45 + g / uCalm * .35) * -min(path, 1.6) * projectionK * .55 / zw * uOn.y; float z1 = zAt(sp + of); if (z1 < zw) { of = vec2(0.); z1 = z0; }
        under = vec4(texture2D(tBed, sp + of * 1.04).r, texture2D(tBed, sp + of).g, texture2D(tBed, sp + of * .96).b, 1.); path = max(z1 - zw, 0.) * dist / zw; under.rgb *= 1. + lens * exp(-path * .5) * clamp(SUNK, .25, 1.); }
    #endif
    vec3 trans = exp(-path * vec3(.62, .26, .20)); float a = 1. - dot(trans, vec3(.3, .5, .2));
    vec3 body = uTint * (skyBase(vec3(0., 1., 0.)) * .55 + SUNC * SUNK * .10 * max(SUN.y, .1)); vec3 c = mix(body * a, R, F) + glint; float al = clamp(a + F * (1. - a), 0., 1.);
    float foam = smoothstep(.10, .0, depth + (n0 - .5) * .24 + sin(uTime * .7854 + p.x * .3) * .015) * .35;
    #ifdef FLOW
      { float fn = mix(fbm(vec3(ea * 2.6, 3.), px), fbm(vec3(eb * 2.6 + 5.1, 3.), px), pk), old = smoothstep(.06, .6, fm.z) * uOn.w; foam = max(foam, old * smoothstep(.70 - old * .32, .86 - old * .32, fn + .12) * .8); if (uFall.z > 0.) foam = max(foam, smoothstep(.26, .74, exp(-max(length((p - uFall.xy) * vec2(.42, 1.)) - 1., 0.) * .55) * (.50 + fn)) * uFoot * .85); }
    #endif
    foam *= smoothstep(70., 18., dist);
    c = mix(c, foamC, foam); al = max(al * smoothstep(0., .16, depth), foam);
    #ifdef BEND
      vec3 seen = under.rgb * trans + uTint * (skyBase(vec3(0., 1., 0.)) * .55 + SUNC * SUNK * .10 * max(SUN.y, .1)) * a; c = mix(mix(seen, R, F) + glint, foamC, foam); c = mix(under.rgb, c, smoothstep(.0, .10 + 3. * fwidth(depth), max(depth, foam * .1))); al = 1.;
    #endif
    gl_FragColor = vec4(c, al); gl_FragColor.rgb = air(gl_FragColor.rgb, cameraPosition, vW);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    },
  });
  const m = mesh.material;
  m.transparent = true;
  m.depthWrite = false;
  if (mode === 'puddle') m.defines.PUDDLE = 1;
  if (bend) m.defines.BEND = 1;
  if (ripples) m.defines.RIPPLES = 1;
  if (flow) m.defines.FLOW = 1;
  Object.assign(m.uniforms, {
    uNoise: U.uNoise,
    uTime: U.uTime,
    uWind: U.uWind,
    uWet: U.uWet,
    tLand: { value: land?.tex ?? null },
    uLand: { value: land?.size ?? 0 },
    uCalm: { value: calm },
    uTint: { value: new THREE.Color(tint) },
    uK: { value: strength },
    uOn: { value: new THREE.Vector4(1, 1, 1, 1) }, // reflection, bending, ripples, current
    tRip: ripples?.tex ?? { value: null },
    uRip: ripples?.view ?? { value: new THREE.Vector4(0, 0, 1, 1) },
    tFlow: { value: flow?.tex ?? null },
    uFlow: { value: flow?.size ?? 1 },
    uFall: { value: fall ? new THREE.Vector3(fall.x, fall.z, fall.half) : new THREE.Vector3() },
    tBed: { value: null },
    tDeep: { value: null },
    uCam: { value: new THREE.Vector4(0.1, 900, 1, 1) },
    projectionK: { value: 1 },
    uSwell: swellSize,
    uFoot: { value: 1 },
  });
  const mirror = mesh.onBeforeRender,
    under = bend ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }) : null,
    old = new THREE.Vector2();
  if (under) under.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  mesh.onBeforeRender = (r, s, c) => {
    if (s.overrideMaterial) return; // helper passes (soft corners) do not need a new mirror
    if (!(U.sample & 1)) mirror.call(mesh, r, s, c); // in film, every second sample can share a mirror
    if (!bend) return;
    const main = r.getRenderTarget(),
      shadows = r.shadowMap.autoUpdate;
    if (main) old.set(main.width, main.height);
    else r.getDrawingBufferSize(old);
    under.setSize(old.x, old.y);
    mesh.visible = false;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(under);
    r.clear();
    r.render(s, c);
    r.setRenderTarget(main);
    r.shadowMap.autoUpdate = shadows;
    mesh.visible = true;
    m.uniforms.tBed.value = under.texture;
    m.uniforms.tDeep.value = under.depthTexture;
    m.uniforms.uCam.value.set(c.near, c.far, old.x, old.y);
    m.uniforms.projectionK.value = c.projectionMatrix.elements[5] / 2;
  };
  if (mode !== 'puddle') {
    const on = m.uniforms.uOn.value;
    FX.reflection = (k) => (on.x = +k);
    if (bend) FX.bending = (k) => (on.y = +k);
    if (ripples) FX.ripples = (k) => (on.z = +k);
    if (fall) FX.poolFoam = (k) => (m.uniforms.uFoot.value = +k);
    if (flow) FX.current = (k) => (on.w = +k);
    FX.water = (k) => (mesh.visible = k);
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = level;
  mesh.renderOrder = 5;
  return mesh;
}
