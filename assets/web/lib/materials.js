// PBR materials with flaws, wear, wetness, wind and light passing through. Patterns are computed in 3D, so nothing stretches and nothing repeats.
import * as THREE from 'three';
import { U } from './core.js';

// Each pattern returns colour multiplier (rgb) and height (a). p: metres, px: pixel size in metres.
const PATTERNS = /* glsl */ `
float crags;
// rock that still has shape from 200 m away: layers that dip, broken by gullies. fbm drops what is smaller than a pixel, so it does not flicker
float crag(vec3 p, float px, vec3 n){ px *= 1.6; float a = fbm(p * vec3(.06, .10, .06), px * .08), g = abs(fbm(p * vec3(.22, .07, .22) + 20., px * .2) - .5) * 2., s = fbm(vec3(p.x * .05, p.y * .55 + p.x * .10 + a * 5., p.z * .05), px * .5), f = fbm(p * .8 + 5., px * .8); crags = smoothstep(.0, .5, g) * 1.3 + s * 1.1 + f * .5; return (.55 + s * .75) * (.55 + .6 * smoothstep(.0, .22, g)) * (.8 + f * .4); }
vec4 pattern(vec3 p, float px, vec3 n){ crags = 0.;
#if PAT == 1 // stone
  float a = fbm(p * 1.1, px * 1.1), b = fbm(p * 5. + a * 2., px * 5.), c = fbm(p * 26., px * 26.); float crack = smoothstep(.035, .0, abs(fbm(p * 1.7 + 9., px * 1.7) - .5)) * smoothstep(.48, .66, a) * smoothstep(.40, .62, fbm(p * 3.1 + 60., px * 3.1)); return vec4(mix(vec3(.72,.69,.66), vec3(1.14,1.10,1.02), smoothstep(.3, .7, a)) * (.72 + b * .55) * (1. - crack * .45), b * .016 + c * .006 - crack * .012);
#elif PAT == 2 // plaster, concrete, paper
  float a = fbm(p * .7, px * .7), c = fbm(p * 9., px * 9.), d = fbm(p * 60., px * 60.); return vec4(vec3(.86 + a * .2 + c * .08), c * .004 + d * .0012);
#elif PAT == 3 // wood, grain along the longest object axis set by uScaleP
  float r = fbm(p * vec3(1., 7., 7.) * .8, px * 6.), g = fbm(p * vec3(5., 90., 90.), px * 90.); float ring = .5 + .5 * sin((p.y * 9. + p.z * 5. + r * 5.) * 6.28); return vec4(mix(vec3(.66,.60,.56), vec3(1.12), ring * .55 + r * .45) * (.80 + g * .38), g * .0012 + ring * .0006);
#elif PAT == 4 // brushed or worn metal
  float a = fbm(p * 4., px * 4.), g = fbm(p * vec3(6., 260., 260.), px * 260.); return vec4(vec3(.92 + a * .14), g * .00012);
#elif PAT == 5 // cloth, woven
  float a = fbm(p * 3., px * 3.); float k = smoothstep(.0075, .0022, px); vec2 t = p.xy * 420.; float w = (sin(t.x) * sin(t.y)) * k, slub = fbm(vec3(p.x * 160., p.y * 3., 2.), px * 40.) - .5 + (fbm(vec3(p.x * 3., p.y * 160., 7.), px * 40.) - .5) * .7; return vec4(vec3(.93 + a * .12 + w * .07 + slub * .16), w * .00035 + slub * .0009);
#elif PAT == 6 // ground: soil, grass colour, rock on slopes, sand by the shore
  float a = fbm(p * .16, px * .16), b = fbm(p * .9, px * .9), c = fbm(p * 7., px * 7.); float rock = smoothstep(.80, .62, n.y + (b - .5) * .22), shore = smoothstep(.95, .15, p.y + (a - .5) * .9);
  vec3 g = mix(vec3(.040,.072,.016), vec3(.125,.150,.036), a * .7 + b * .4), k = mix(vec3(.12,.105,.09), vec3(.30,.275,.245), b * .6 + c * .5) * crag(p, px, n), s = vec3(.27,.215,.15) * (.6 + b * .5 + c * .2); g = mix(g, vec3(.11,.08,.05), smoothstep(.62, .75, b)); return vec4(mix(mix(g, s, shore), k, rock), c * .05 + b * .10 * rock);
#elif PAT == 7 // paving: joints between slabs
  vec2 q = p.xz / vec2(1.15, .72); q.x += mod(floor(q.y), 2.) * .5; vec2 i = floor(q), f = fract(q); float e = min(min(f.x, 1. - f.x) * 1.15, min(f.y, 1. - f.y) * .72), j = smoothstep(.006, .022, e), id = h31(vec3(i, 4.)), a = fbm(p * 1.4, px * 1.4), c = fbm(p * 22., px * 22.); return vec4(vec3((.68 + id * .34) * (.8 + a * .32 + c * .12)) * mix(vec3(.35,.32,.28), vec3(1), j), j * .014 + a * .012 + c * .003 + id * .003);
#elif PAT == 8 // cracked cliff: strata, lichen, dark cracks, moss at the damp edges. vRock comes from makeCliff() in falls.js
  float a = fbm(p * .45, px * .45), c = fbm(p * 2.4 + a, px * 2.4), f = fbm(p * 11., px * 11.), l = fbm(p * 1.1 + 31., px * 1.1), band = sin(p.y * 3.1 + a * 9. + p.x * .12) * .5 + .5, crack = smoothstep(.035, .0, abs(fbm(p * 1.3 + 9., px * 1.3) - .5));
  vec3 k = mix(vec3(.15, .165, .19), vec3(.42, .42, .415), clamp(a * .9 + c * .8 - .38, 0., 1.)); k = mix(k, k * vec3(1.16, 1.02, .84), band * .4) * (.68 + .6 * f) * (.35 + .75 * vRock.y) * (1. - crack * .5); k = mix(k, vec3(.50, .50, .47), smoothstep(.56, .70, f * .4 + l * .6) * .4 * vRock.y);
  float moss = smoothstep(.52, .76, n.y * .55 + l * .45 + (c - .5) * .8 + vRock.x * (1. - vRock.x) * .75); return vec4(mix(k, mix(vec3(.040, .066, .018), vec3(.15, .18, .05), f * .6 + c * .4), moss * .9), c * .05 + f * .018 - crack * .02 + moss * .01);
#elif PAT == 11 // marble: thin dark veins in a pale, slightly cloudy stone
  float a = fbm(p * 1.1, px * 1.1), b = fbm(p * 3.2 + a * 3., px * 3.2), v = smoothstep(.055, .0, abs(fbm(p * 1.4 + b * .9 + 4., px * 1.4) - .5)), w = smoothstep(.02, .0, abs(fbm(p * 3.4 + a * 1.6, px * 3.4) - .5)); return vec4(vec3(.93 + a * .10) * (1. - v * .34 * b * 1.6) * (1. - w * .16) * mix(vec3(1.), vec3(.93, .95, .98), b), 0.);
#elif PAT == 9 // wind-blown sand: ripples across the wind that die out on the steep side, with thin veils of moving sand
  float a = fbm(p * .22, px * .22), b = fbm(p * 1.3 + 7., px * 1.3), c = fbm(p * 42., px * 42.), flat_ = smoothstep(.84, .93, n.y); vec2 d = vec2(.86, .5); float u = dot(p.xz, d) + (a - .5) * 2.6 + (b - .5) * .30, k = smoothstep(.05, .012, px), s = fract(u / .13), rip = (s < .7 ? s / .7 : (1. - s) / .3) * k * flat_ * smoothstep(.30, .55, b + a * .4);
  vec3 g = vec3(p.xz * .5, 0.); float t = uTime / 8., veil = vnoise(vec3((p.x * .86 + p.z * .5) * .5 - t * 32., (p.z * .86 - p.x * .5) * 2.2, 3.)) * vnoise(vec3((p.x * .86 + p.z * .5) * 1.5 - t * 64., (p.z * .86 - p.x * .5) * 5., 9.));
  return vec4(mix(vec3(.40, .235, .115), vec3(.60, .395, .215), a * .55 + b * .30 + c * .22) * (1. - rip * .13) * (1. + smoothstep(.30, .62, veil) * uWind * .55 * smoothstep(60., 6., length(p - cameraPosition))), rip * .013 + c * .0022);
#elif PAT == 10 // snow: wind-packed drifts, rock where it is too steep to hold
  float a = fbm(p * .35, px * .35), c = fbm(p * vec3(1.6, 1.6, 5.) + a * 3., px * 4.), f = fbm(p * 30., px * 30.), k = crag(p, px, n), rock = smoothstep(.80, .66, n.y + (a - .5) * .30 + (crags - 1.2) * .10);
  vec3 s = vec3(.84, .875, .92) * (.93 + .10 * a); return vec4(mix(s, vec3(.13, .125, .125) * k, rock), mix(c * .045 + f * .003, f * .02, rock));
#else
  return vec4(vec3(1.), 0.);
#endif
}`;
const PAT = { none: 0, stone: 1, plaster: 2, wood: 3, metal: 4, cloth: 5, ground: 6, paving: 7, cliff: 8, sand: 9, snow: 10, marble: 11 };

const WIND = /* glsl */ `
uniform float uTime, uWind; uniform vec3 uScaleP; varying vec3 vP; varying vec3 vWN;
float gust(vec3 w){ return .55 + .45 * sin(dot(w.xz, vec2(.09, .06)) - uTime * 0.785398) + .25 * sin(dot(w.xz, vec2(-.05, .16)) - uTime * 1.570796); }
float fold(float a){ float s = .5 + .5 * sin(a); return s * s * (1.6 - .2 * s) * 1.43 - 1.; } // round on top, tight in the valley, as heavy cloth hangs
vec3 cloth(vec2 u, float t){ float a = u.x * 5.2 + sin(u.y * 1.3 + t * .35) * .55 + sin(u.x * 1.7 - t * .22) * .8; return vec3(sin(u.y * 2. + t * .5) * .03, 0., (fold(a) * .5 + fold(a * 1.9 + u.y * .55 + t * .4) * .20 + fold(a * 3.7 - u.y * .9) * .04) * (.50 + .10 * sin(u.y * 1.1 + t * .3))); }`;

/**
 * real({color, roughness, metalness, ...}, {pattern, scale, bump, wear, wind, glow, wet, axis})
 * sway: a cloth from hangCloth() in life.js. caustics: water level, for the bed and stones that get wet.
 * wind: 'grass' | 'leaf' | 'cloth'. glow: how much light passes through, 0-1. wet: false keeps it dry in the rain (indoors, lamps).
 */
export function real(
  params,
  {
    pattern = 'plaster',
    scale = 1,
    bump = 1,
    wear = true,
    wind = null,
    glow = 0,
    wet = true,
    axis = null,
    vary = 0.13,
    caustics = null,
    liquid = false,
    sway = null,
  } = {},
) {
  const phys = ['clearcoat', 'sheen', 'transmission', 'iridescence', 'anisotropy'].some((k) => params[k]);
  const m = new THREE[phys ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](params);
  const s = new THREE.Vector3(1, 1, 1).multiplyScalar(scale);
  m.onBeforeCompile = (sh) => {
    Object.assign(
      sh.uniforms,
      { uTime: U.uTime, uWind: U.uWind, uWet: U.uWet, uAge: U.uAge, uNoise: U.uNoise, uGlow: U.uGlow, uCausK: U.uCausK, uShore: U.uShore },
      {
        uScaleP: { value: s },
        uCaus: { value: caustics ?? -1e3 },
        ...(sway ? { uCloth: { value: sway.tex }, uSize: { value: new THREE.Vector2(sway.w, sway.h) } } : {}),
      },
    );
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${WIND}${pattern === 'cliff' ? 'attribute vec2 aRock; varying vec2 vRock;' : ''}${sway ? `uniform highp sampler3D uCloth; uniform vec2 uSize; vec3 hang(vec2 p){ vec2 k = vec2(p.x / uSize.x, -p.y / uSize.y); return texture(uCloth, vec3((k * vec2(${sway.A - 1}., ${sway.B - 1}.) + .5) / vec2(${sway.A}., ${sway.B}.), uTime / 8.)).xyz; }` : ''}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n${wind === 'cloth' ? 'vec3 cA = cloth(position.xy + vec2(.01, 0.), uTime), cB = cloth(position.xy + vec2(0., .01), uTime), cO = cloth(position.xy, uTime); objectNormal = normalize(cross(vec3(.01, 0., 0.) + cA - cO, vec3(0., .01, 0.) + cB - cO));\n#ifdef USE_TANGENT\nobjectTangent = normalize(vec3(.01, 0., 0.) + cA - cO);\n#endif' : ''}${sway ? 'vec3 hO = hang(position.xy), hX = vec3(.02, 0., 0.) + hang(position.xy + vec2(.02, 0.)) - hO, hY = vec3(0., .02, 0.) + hang(position.xy + vec2(0., .02)) - hO; { vec3 n0 = objectNormal; hX = normalize(hX); hY = normalize(hY); objectNormal = normalize(cross(hX, hY) * n0.z + hX * n0.x + hY * n0.y); }' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${pattern === 'cliff' ? 'vRock = aRock;' : ''}
        mat4 rmI = mat4(1.);
        #ifdef USE_INSTANCING
          rmI = instanceMatrix;
        #endif
        vec3 w0 = (modelMatrix * rmI * vec4(position, 1.)).xyz, root = (modelMatrix * rmI * vec4(0., 0., 0., 1.)).xyz;
        ${wind === 'grass' ? 'float bend = position.y * position.y, g0 = gust(root) * uWind; vec3 mv = vec3(.9, 0., .45) * g0 * bend * .75 + vec3(sin(uTime * 4.712388 + root.x * 9.), 0., cos(uTime * 3.926990 + root.z * 8.)) * bend * .10 * uWind; { float d = min(length(mv.xz), .95 * position.y); mv.y = sqrt(max(position.y * position.y - d * d, 0.)) - position.y; } /* the tip sinks as it leans, so the stem keeps its length */ mv *= length(rmI[1].xyz); transformed += inverse(mat3(rmI)) * mv;' : ''}
        ${wind === 'leaf' ? 'float g0 = gust(root) * uWind, hh = max(position.y, 0.); vec3 mv = vec3(.8, 0., .4) * (sin(uTime * 0.785398 + root.x) * .3 + .5) * g0 * hh * hh * .0045 + vec3(sin(uTime * 2.356194 + position.x * 1.4 + root.z), sin(uTime * 2.356194 + position.z * 1.9), cos(uTime * 1.570796 + position.y * 1.7)) * .028 * uWind * smoothstep(1., 4., hh) + (sin(uTime * 7.068582 + dot(position, vec3(13., 17., 11.))) * .012 * uWind) * normal; transformed += mv;' : ''}
        ${wind === 'cloth' ? 'transformed += cloth(position.xy, uTime);' : ''}${sway ? 'transformed += hO; w0 = (modelMatrix * vec4(transformed, 1.)).xyz;' : ''}
        vP = ${axis ? 'position' : 'w0'} * uScaleP; ${axis === 'y' ? 'vP = vP.yxz;' : axis === 'z' ? 'vP = vP.zyx;' : ''} vWN = normalize(mat3(modelMatrix) * mat3(rmI) * objectNormal);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n#define PAT ${PAT[pattern]}\nuniform float uWind, uWet, uAge, uTime, uCaus, uGlow, uCausK, uShore; uniform vec3 uScaleP; varying vec3 vP; varying vec3 vWN; vec4 pat; float puddle;${pattern === 'cliff' ? ' varying vec2 vRock;' : ''}`,
      )
      // leaves and grass keep their soft outward normal on both sides; flipping it would speckle the crown with black
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>\n${wind === 'leaf' || wind === 'grass' ? '#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif' : ''}`,
      )
      .replace(
        'void main() {',
        `${PATTERNS}\nvec3 bumped(vec3 pos, vec3 n, float h, float face){ vec3 dx = dFdx(pos), dy = dFdy(pos); float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1) * face; return normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2)); }\nvoid main() {`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float px = length(fwidth(vP)); vec3 wn = normalize(vWN); pat = pattern(vP, px, wn); diffuseColor.rgb *= pat.rgb;
        ${wear && pattern !== 'ground' ? 'float grime = fbm(vP * 1.9 + 40., px * 1.9), drip = fbm(vP * vec3(5., .5, 5.) + 70., px * 5.); diffuseColor.rgb *= 1. - uAge * .55 * smoothstep(.45, .75, grime * .6 + drip * .4);' : ''}
        ${wind === 'cloth' ? 'diffuseColor.rgb *= mix(vec3(.30, .32, .38), vec3(1.), smoothstep(.25, .98, abs(wn.z)));' : ''}
        puddle = ${wet ? 'uWet * smoothstep(.75, .98, wn.y) * smoothstep(.50, .40, fbm(vP * .45 + 5., px))' : '0.'}; float wetK = ${wet ? 'uWet * mix(.75, 1., smoothstep(-.2, .7, wn.y))' : '0.'}; ${pattern === 'cliff' ? 'wetK = max(wetK, .72 * smoothstep(.04, .55, vRock.x + (fbm(vP * 2.4, px) - .5) * .3));' : ''} ${caustics != null ? 'wetK = max(wetK, uShore * smoothstep(.26, .06, vP.y / uScaleP.y - uCaus + (fbm(vP * 1.3, px) - .5) * .2));' : ''}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float smudge = fbm(vP * 2.3 + 11., px * 2.3) - .5, fine = fbm(vP * 13. + 3., px * 13.) - .5; roughnessFactor = clamp(roughnessFactor + (smudge * 1.6 + fine * .8) * ${vary.toFixed(3)}, .04, 1.);
        // wet: porous colour darkens, the film on top turns glossy
        float por = clamp((roughnessFactor - .35) * 1.5, 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * diffuseColor.rgb * .5 + diffuseColor.rgb * .32, por * wetK); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .24), wetK * .8); roughnessFactor = mix(roughnessFactor, .045, puddle);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${bump && pattern !== 'none' ? `{ vec3 b = bumped(-vViewPosition, normal, pat.a * ${bump.toFixed(3)} * (1. - puddle), faceDirection); normal = normalize(mix(normal, b, smoothstep(.055, .012, px))); }` : ''}
        ${
          ['ground', 'snow'].includes(pattern)
            ? `{ // relief of far rock. Screen derivatives are shared by blocks of 2 x 2 pixels and would show as squares, so ask for the height three times instead
          vec3 dx = dFdx(vP), dy = dFdy(vP); float k = smoothstep(1.4, .5, px) * smoothstep(.86, .70, wn.y);
          if (k > .01) { crag(vP, px, wn); float h = crags; crag(vP + dx, px, wn); float hx = crags - h; crag(vP + dy, px, wn); float hy = crags - h; vec3 pos = -vViewPosition, X = dFdx(pos), Y = dFdy(pos), r1 = cross(Y, normal), r2 = cross(normal, X); float det = dot(X, r1) * faceDirection; normal = normalize(mix(normal, normalize(abs(det) * normal - sign(det) * .8 * (hx * r1 + hy * r2)), k)); } }`
            : ''
        }
        ${liquid ? 'diffuseColor.rgb *= mix(.22, 1.35, pow(abs(dot(normal, normalize(vViewPosition))), 1.6)) * mix(.55, 1.25, smoothstep(.1, .85, vP.y));' : ''}
        ${
          pattern === 'snow' || pattern === 'sand'
            ? `{ // a few crystals face you exactly and flash
          vec3 cell = floor(vP * 160.); float on = step(${pattern === 'snow' ? '.985' : '.994'}, h31(cell)) * smoothstep(.012, .003, px); totalEmissiveRadiance += on * diffuseColor.rgb * ${pattern === 'snow' ? '1.6' : '1.1'} * pow(h31(cell + floor(vViewPosition * 3.)), 4.); }`
            : ''
        }
        // shiny bumps smaller than a pixel would sparkle: turn that lost detail into roughness instead
        { vec3 q = fwidth(normal); roughnessFactor = min(1., sqrt(roughnessFactor * roughnessFactor + min(.18, dot(q, q) * .5))); }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        ${
          glow
            ? `#if NUM_DIR_LIGHTS > 0
          { // veins and folds are thicker, so they let less light through
          float vein = ${sway || wind === 'cloth' ? '.55 + pat.r * .4' : 'smoothstep(.0, .10, abs(fbm(vP * 21. + 7., px * 21.) - .5))'}, thin = (.45 + .75 * vein) * uGlow; vec3 V = normalize(vViewPosition), tint = diffuseColor.rgb * mix(vec3(1.), diffuseColor.rgb * 1.6, .5) * thin * ${glow.toFixed(3)};
          vec3 L = directionalLights[0].direction; float through = pow(clamp(dot(V, -normalize(L + normal * .35)), 0., 1.), 3.) + .22 * clamp(dot(-normal, L), 0., 1.); reflectedLight.directDiffuse += directionalLights[0].color * tint * through;
          #if NUM_POINT_LIGHTS > 0
            for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 l = pointLights[i].position + vViewPosition; float d = length(l); l /= d; reflectedLight.directDiffuse += pointLights[i].color * getDistanceAttenuation(d, pointLights[i].distance, pointLights[i].decay) * tint * (pow(clamp(dot(V, -normalize(l + normal * .35)), 0., 1.), 3.) + .22 * clamp(dot(-normal, l), 0., 1.)); }
          #endif
        }
        #endif`
            : ''
        }
        if (vP.y < uCaus) { vec2 c = vP.xz * 1.1; float t = uTime * .785398, k = 0.; for (int i = 0; i < 3; i++) { c += vec2(sin(c.y * 1.7 + t + float(i)), cos(c.x * 1.6 - t)) * .55; k += pow(1. - abs(sin(c.x + c.y * .6)), 6.); } reflectedLight.directDiffuse *= 1. + k * uCausK * 1.1 * exp((vP.y - uCaus) * .8); }`,
      );
    // the air code already carries the noise functions, so it must come before they are used
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', '')
      .replace('#include <common>', `#include <common>\n#include <fog_pars_fragment>\n${U.noise}`);
  };
  m.customProgramCacheKey = () => [pattern, bump, wear, wind, glow, wet, axis, vary, caustics != null, liquid, !!sway].join();
  return m;
}

/** Paper or glass that is lit from inside, brighter in the middle. */
export const glowing = (color, strength) =>
  new THREE.MeshStandardMaterial({ color: '#2a1a0c', emissive: color, emissiveIntensity: strength, roughness: 0.7 });
