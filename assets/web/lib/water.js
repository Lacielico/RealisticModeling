// Water: mirrors at low angles, clear when you look down, tinted by its real depth, with a soft foamy shore. Also used for puddles.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { U } from './core.js';

/**
 * land: optional {tex, size} height map in metres, which gives the depth. mode 'puddle' shows only in patches.
 * The bed shows through by blending, which costs little. For true bending of what lies below, copy the scene colour and depth first and read them with an offset (references/water.md).
 */
export function makeWater(
  mood,
  { size = 200, level = 0, land = null, mode = 'lake', scale = 0.6, calm = 1, tint = '#1d4a4a', strength = 1 } = {},
) {
  const w = Math.max(256, Math.round(innerWidth * scale * devicePixelRatio)),
    h = Math.max(256, Math.round(innerHeight * scale * devicePixelRatio));
  const mesh = new Reflector(new THREE.PlaneGeometry(size, size), {
    textureWidth: w,
    textureHeight: h,
    multisample: 2,
    clipBias: 0.002,
    shader: {
      name: 'RealWater',
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null } },
      vertexShader:
        'uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vW; void main(){ vR = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, tLand; uniform float uTime, uWind, uLand, uCalm, uWet, uK; uniform vec3 uTint; varying vec4 vR; varying vec3 vW;
${mood.glsl}
// sum of travelling waves: the slope is worked out directly, so no normal map is needed
vec2 wave(vec2 p, vec2 d, float k, float a, float sp){ return d * k * a * cos(dot(p, d) * k + uTime * sp); }
void main(){
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 p = vW.xz; float wind = .35 + uWind;
  float far = smoothstep(90., 8., dist);
  vec2 g = (wave(p, vec2(.86, .5), .8, .020, .9) + wave(p, vec2(-.4, .92), 1.3, .012, 1.2) + wave(p, vec2(.98, -.2), 2.3, .006, 1.7)) * wind;
  vec3 q = vec3(p * 1.5 + uTime * vec2(.10, .07), uTime * .22); float px = dist * .0016, e = .06; float n0 = fbm(q, px); g += vec2(fbm(q + vec3(e, 0., 0.), px) - n0, fbm(q + vec3(0., e, 0.), px) - n0) / e * .055 * wind * far;
  #ifdef PUDDLE
    g *= .22; vec2 rp = p * 2.2, ri = floor(rp); for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 c = ri + vec2(a, b); float r0 = h31(vec3(c, 1.)), t = fract(uTime * .8 + r0), r = length(rp - c - .2 - .6 * vec2(r0, h31(vec3(c, 2.)))); vec2 dir = normalize(rp - c - .5 + 1e-3); g += dir * sin((r - t * .9) * 34.) * smoothstep(.12, 0., abs(r - t * .9)) * (1. - t) * .10 * uWet * far; }
  #endif
  g /= uCalm; vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(N, V), .02);
  float F = .02 + .98 * pow(1. - nv, 5.); F = mix(F, .55, smoothstep(.02, .0, V.y) * .3);
  vec2 uv = vR.xy / vR.w + N.xz * (.045 + .10 / (1. + dist * .2)); vec3 R = texture2D(tDiffuse, uv).rgb;
  vec3 H = normalize(V + SUN); float spec = pow(max(dot(N, H), 0.), 900.) * 14. + pow(max(dot(N, H), 0.), 120.) * .5; vec3 glint = SUNC * SUNK * spec * smoothstep(0., .06, SUN.y);
  float depth = 3.; if (uLand > 0.) { vec2 t = p / uLand + .5; depth = max(0., vW.y - texture2D(tLand, t).r); }
  #ifdef PUDDLE
    float m = smoothstep(.505, .41, fbm(vec3(p.x, vW.y, p.y) * .45 + 5., .01)) * uK; float al = clamp(F * 2.2 + .10, 0., .92) * m; gl_FragColor = vec4(R + glint * m, al);
  #else
    float path = depth / max(V.y, .22); vec3 trans = exp(-path * vec3(.62, .26, .20)); float a = 1. - dot(trans, vec3(.3, .5, .2));
    vec3 body = uTint * (skyBase(vec3(0., 1., 0.)) * .55 + SUNC * SUNK * .10 * max(SUN.y, .1)); vec3 c = mix(body * a, R, F) + glint; float al = clamp(a + F * (1. - a), 0., 1.);
    float foam = smoothstep(.10, .0, depth + (n0 - .5) * .24 + sin(uTime * .8 + p.x * .3) * .015) * .35; c = mix(c, skyBase(vec3(0., .6, .0)) * .9 + SUNC * SUNK * .06, foam); al = max(al * smoothstep(0., .16, depth), foam);
    gl_FragColor = vec4(c / max(al, .02) * al + 0., al); gl_FragColor.rgb = air(gl_FragColor.rgb, cameraPosition, vW);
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
  });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = level;
  mesh.renderOrder = 5;
  return mesh;
}
