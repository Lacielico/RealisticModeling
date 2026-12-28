// Things that move by physics: swell and floating, ripples, river current, drifting leaves, spray, hanging cloth, a rowing boat.
// Everything depends only on the time, or restarts from a settled state, so stills and film frames can be repeated.
import * as THREE from 'three';
import { U } from './core.js';
import { rng } from './nature.js';

const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- swell and floating ----------
// [seconds, height in metres, direction, phase]. Length follows from the time: L = 1.56 T^2. Every time divides 8 s, so an 8 s film closes.
export const WAVES = [
  [8, 0.03, 0.3, 0],
  [4, 0.02, -0.55, 1.3],
  [8 / 3, 0.013, 1.15, 2.1],
  [2, 0.007, -1.5, 0.6],
  [1.6, 0.006, 0.75, 4.2],
  [8 / 7, 0.0026, -0.2, 5.1],
];
const kOf = (T) => (2 * Math.PI) / (1.5613 * T * T);
export const swellSize = { value: 1 };
const windK = () => (0.35 + U.uWind.value) * swellSize.value;
export function swell(x, z, t) {
  let y = 0;
  for (const [T, a, d, p] of WAVES) y += a * Math.sin(kOf(T) * (x * Math.cos(d) + z * Math.sin(d)) - (6.28318 * t) / T + p);
  return y * windK();
}
/** The same waves for the water shader: slope of the surface at p. */
export const SWELL = `vec2 swellSlope(vec2 p, float t){ vec2 s = vec2(0.); ${WAVES.map(([T, a, d, p]) => {
  const k = kOf(T),
    c = Math.cos(d),
    s = Math.sin(d),
    f = (x) => x.toFixed(5);
  return `s += vec2(${f(c)}, ${f(s)}) * ${f(a * k)} * cos(dot(p, vec2(${f(c * k)}, ${f(s * k)})) - t * ${f(6.28318 / T)} + ${f(p)});`;
}).join(' ')} return s; }`;
/** Read the swell under a grid of hull points. The average lifts, the differences tilt. */
export function afloat(x, z, yaw, t, len, beam) {
  let h = 0,
    w = 0,
    hf = 0,
    ff = 0,
    hq = 0,
    qq = 0;
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) {
      const f = (i / 2) * len * 0.5,
        q = j * beam * 0.5,
        k = 1 - 0.16 * i * i,
        y = swell(x + s * f + c * q, z + c * f - s * q, t);
      h += y * k;
      w += k;
      hf += y * f * k;
      ff += f * f * k;
      hq += y * q * k;
      qq += q * q * k;
    }
  return { y: h / w, pitch: -Math.atan(hf / ff), roll: Math.atan(hq / qq) };
}

// ---------- ripples ----------
const QUAD = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Wave equation on a grid that follows the view in whole cells. push(t, put) may add up to 14 touches a step: put(x, z, strength, radius). */
export class Ripples {
  constructor(renderer, n, push, span = 40) {
    const gl = renderer.getContext(),
      full = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('OES_texture_float_linear');
    const rt = () =>
      new THREE.WebGLRenderTarget(n, n, {
        type: full ? THREE.FloatType : THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        depthBuffer: false,
      });
    Object.assign(this, { r: renderer, n, span, push, a: rt(), b: rt(), last: null, x: 0, z: 0 });
    this.d = [...Array(14)].map(() => new THREE.Vector4());
    this.view = { value: new THREE.Vector4(0, 0, span, 1 / n) };
    this.tex = { value: this.a.texture };
    const c = (1.5 / 60 / (span / n)) ** 2; // rings travel about 1.5 m a second
    this.m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { q: { value: null }, sh: { value: new THREE.Vector2() }, d: { value: this.d }, e: { value: 1 / n } },
      vertexShader: QUAD,
      fragmentShader: `uniform sampler2D q; uniform vec2 sh; uniform vec4 d[14]; uniform float e; varying vec2 u;
void main(){ vec2 p = u + sh; vec4 s = texture2D(q, p); float lap = texture2D(q, p + vec2(e, 0.)).r + texture2D(q, p - vec2(e, 0.)).r + texture2D(q, p + vec2(0., e)).r + texture2D(q, p - vec2(0., e)).r - 4. * s.r;
  float h = s.r + (s.r - s.g) * .992 + ${c.toFixed(5)} * lap; h *= .9985; for (int i = 0; i < 14; i++) { vec2 g = (u - d[i].xy) / d[i].w; h += d[i].z * exp(-dot(g, g)); }
  vec2 b = smoothstep(vec2(0.), vec2(.06), u) * smoothstep(vec2(0.), vec2(.06), 1. - u); gl_FragColor = vec4(clamp(h, -.2, .2) * b.x * b.y, s.r * b.x * b.y, 0., 1.); }`,
    });
    this.s = new THREE.Scene();
    this.s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m));
    this.c = new THREE.Camera();
  }
  one(i, x, z) {
    const cell = this.span / this.n,
      nx = Math.round(x / cell) * cell,
      nz = Math.round(z / cell) * cell;
    this.m.uniforms.sh.value.set((nx - this.x) / this.span, (nz - this.z) / this.span);
    this.x = nx;
    this.z = nz;
    let k = 0;
    for (const v of this.d) v.set(9, 9, 0, 1);
    this.push(i / 60, (px, pz, s, rad) => {
      if (k < 14) this.d[k++].set((px - nx) / this.span + 0.5, (pz - nz) / this.span + 0.5, s, rad / this.span);
    });
    this.m.uniforms.q.value = this.a.texture;
    this.r.setRenderTarget(this.b);
    this.r.render(this.s, this.c);
    [this.a, this.b] = [this.b, this.a];
  }
  to(t, x, z) {
    const i = Math.floor(t * 60 + 1e-4),
      old = this.r.getRenderTarget();
    let from = this.last === null ? null : this.last + 1;
    if (from === null || from > i + 1 || i - from > (U.live ? 30 : 8)) {
      // a jump: start flat and let it settle, so the same moment always looks the same
      for (const q of [this.a, this.b]) {
        this.r.setRenderTarget(q);
        this.r.clear();
      }
      from = i - 300;
    }
    if (U.live && i - from < 40) from = Math.max(from, i - 5); // a slow device skips steps instead of falling behind
    for (let k = from; k <= i; k++) this.one(k, x, z);
    this.last = i;
    this.r.setRenderTarget(old);
    this.view.value.set(this.x, this.z, this.span, 1 / this.n);
    this.tex.value = this.a.texture;
  }
}

// ---------- river current ----------
/**
 * Solve how water runs between its real banks (potential flow). height(x, z) in metres, water level 0.
 * from: [[x, z, radius, share], ...] where water enters, to: [x, z, radius] where it leaves. foamAt: [x, z, radius] foam starts here.
 * Returns {tex, at(x, z), size, info}. tex: speed x, speed z, foam, distance to the bank.
 */
export function solveFlow(height, { size, n = 256, from, to, foamAt = null, speed = 0.4, max = 1.2 }) {
  const d = size / n,
    N = n * n,
    wet = new Uint8Array(N),
    X = (i) => (i + 0.5) * d - size / 2,
    id = (i, j) => j * n + i,
    cell = (x, z) => id(clamp(Math.floor((x + size / 2) / d), 1, n - 2), clamp(Math.floor((z + size / 2) / d), 1, n - 2)),
    near = (c, x, z) => Math.hypot(X(c % n) - x, X((c / n) | 0) - z);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) wet[id(i, j)] = height(X(i), X(j)) < -0.05 ? 1 : 0;
  // keep only the water that is connected to the way out
  const cells = [],
    seen = new Uint8Array(N),
    start = [];
  for (let c = 0; c < N; c++)
    if (wet[c] && near(c, to[0], to[1]) < to[2]) {
      seen[c] = 1;
      start.push(c);
    }
  const out = start.length;
  while (start.length) {
    const c = start.pop();
    cells.push(c);
    for (const o of [1, -1, n, -n])
      if (wet[c + o] && !seen[c + o]) {
        seen[c + o] = 1;
        start.push(c + o);
      }
  }
  for (let c = 0; c < N; c++) wet[c] &= seen[c];
  const src = new Float64Array(N);
  let total = 0;
  for (const [x, z, r, share] of from) {
    const q = cells.filter((c) => near(c, x, z) < r);
    for (const c of q) src[c] += share / q.length;
    if (q.length) total += share;
  }
  for (const c of cells) if (near(c, to[0], to[1]) < to[2]) src[c] -= total / out;
  // over-relaxation; a dry neighbour reflects, so nothing crosses a bank
  const f = new Float64Array(N);
  let err = 1,
    it = 0;
  for (; it < 4000 && err > 1e-6; it++) {
    err = 0;
    for (const c of cells) {
      let s = 0,
        w = 0;
      for (const o of [1, -1, n, -n])
        if (wet[c + o]) {
          s += f[c + o];
          w++;
        }
      if (!w) continue;
      const e = (s + src[c]) / w - f[c];
      f[c] += 1.97 * e;
      err = Math.max(err, Math.abs(e));
    }
  }
  const vx = new Float64Array(N),
    vz = new Float64Array(N),
    dist = new Float32Array(N);
  const slope = (c, a, b) => (wet[a] && wet[b] ? (f[a] - f[b]) / 2 : wet[a] ? (f[a] - f[c]) / 2 : wet[b] ? (f[c] - f[b]) / 2 : 0);
  for (const c of cells) {
    vx[c] = -slope(c, c + 1, c - 1);
    vz[c] = -slope(c, c + n, c - n);
    dist[c] = 1e3;
  }
  for (const s of [1, -1])
    for (let k = 0; k < N; k++) {
      const c = s > 0 ? k : N - 1 - k;
      if (wet[c])
        dist[c] = Math.min(dist[c], dist[c - s] + d, dist[c - s * n] + d, dist[c - s * n - s] + d * 1.41, dist[c - s * n + s] + d * 1.41);
    }
  // middle of the river runs at the wanted speed; slower at the banks, with slow eddies in the slack water
  const deep = cells.map((c) => dist[c]).sort((a, b) => a - b)[(cells.length * 0.8) | 0],
    mid = cells
      .filter((c) => dist[c] >= deep)
      .map((c) => Math.hypot(vx[c], vz[c]))
      .sort((a, b) => a - b),
    S = speed / (mid[(mid.length / 2) | 0] || 1);
  const psi = (x, z) => Math.sin(x * 0.9 + Math.sin(z * 0.5) * 1.3) * Math.cos(z * 0.8 + Math.sin(x * 0.4)) * 0.5;
  for (const c of cells) {
    const x = X(c % n),
      z = X((c / n) | 0),
      b = 0.18 + 0.82 * step(0, deep * 0.8, dist[c]),
      e = 0.16 * step(0.6, 2, dist[c]) * (1 - step(deep * 0.6, deep, dist[c]));
    vx[c] = vx[c] * S * b + (psi(x, z + 0.3) - psi(x, z - 0.3)) * e;
    vz[c] = vz[c] * S * b - (psi(x + 0.3, z) - psi(x - 0.3, z)) * e;
    const q = Math.hypot(vx[c], vz[c]);
    if (q > max * 0.9) {
      vx[c] *= (max * 0.9) / q;
      vz[c] *= (max * 0.9) / q;
    }
  }
  // foam: follow the water back in time and ask how long ago it was under the fall
  const px = new Uint8Array(N * 4),
    foam = new Float32Array(N);
  if (foamAt)
    for (const c of cells) {
      let x = X(c % n),
        z = X((c / n) | 0);
      for (let t = 0; t < 60 && foam[c] < 0.9; t++) {
        foam[c] = Math.max(foam[c], (1 - step(foamAt[2] * 0.6, foamAt[2], Math.hypot(x - foamAt[0], z - foamAt[1]))) * Math.exp(-t / 20));
        const q = cell(x, z);
        x -= vx[q];
        z -= vz[q];
      }
    }
  const byte = (v) => clamp(Math.round((v / max / 2 + 0.5) * 255), 0, 255);
  for (let c = 0; c < N; c++)
    px.set(wet[c] ? [byte(vx[c]), byte(vz[c]), foam[c] * 255, clamp(dist[c] / 16, 0, 1) * 255] : [128, 128, 0, 0], c * 4);
  // dry cells beside water copy it, so blending does not stop the current at the edge
  for (let p = 0; p < 2; p++) {
    const s = px.slice();
    for (let c = n + 1; c < N - n - 1; c++)
      if (!s[c * 4 + 3] && s[c * 4] === 128 && s[c * 4 + 1] === 128)
        for (const o of [1, -1, n, -n])
          if (s[(c + o) * 4] !== 128 || s[(c + o) * 4 + 1] !== 128) {
            px.set(s.subarray((c + o) * 4, (c + o) * 4 + 3), c * 4);
            break;
          }
  }
  const tex = new THREE.DataTexture(px, n, n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  let across = 0,
    m = 0;
  for (const c of cells)
    if (dist[c] < d * 1.6) {
      const gx = dist[c + 1] - dist[c - 1],
        gz = dist[c + n] - dist[c - n],
        l = Math.hypot(gx, gz) || 1;
      across += Math.abs(vx[c] * gx + vz[c] * gz) / l;
      m++;
    }
  return {
    tex,
    size,
    max,
    at: (x, z) => {
      const c = cell(x, z);
      return wet[c] ? [vx[c], vz[c]] : [0, 0];
    },
    info: { steps: it, waterCells: cells.length, middle: speed, acrossBank: +(across / Math.max(1, m)).toFixed(3) },
  };
}

/** Leaves or petals that lie on the water and drift with the same current. Each lives 16 s and fades in and out by size. */
export function makeFloaters(count, seed, { flow = null, height, around, spread = 9, color = '#c98a3a', size = 0.05 }) {
  const r = rng(seed),
    F = 65,
    LIFE = 16,
    paths = [];
  for (let i = 0; i < count * 40 && paths.length < count; i++) {
    let x = around[0] + (r() * 2 - 1) * spread,
      z = around[1] + (r() * 2 - 1) * spread;
    if (height(x, z) > -0.12) continue;
    const p = new Float32Array(F * 2);
    for (let k = 0; k < F; k++) {
      p[k * 2] = x;
      p[k * 2 + 1] = z;
      const v = flow ? flow.at(x, z) : [0.02, 0.01],
        nx = x + (v[0] * LIFE) / (F - 1),
        nz = z + (v[1] * LIFE) / (F - 1);
      if (height(nx, nz) < -0.04) {
        x = nx;
        z = nz;
      }
    }
    paths.push({ p, off: r(), yaw: r() * 6.28, spin: (r() - 0.5) * 0.9, s: size * (0.6 + r() * 0.8) });
  }
  const g = new THREE.CircleGeometry(1, 10).scale(0.62, 1, 1).rotateX(-Math.PI / 2),
    P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, (P.getX(i) ** 2 + P.getZ(i) ** 2) * 0.22);
  g.computeVertexNormals();
  const im = new THREE.InstancedMesh(
      g,
      new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }),
      Math.max(1, paths.length),
    ),
    O = new THREE.Object3D(),
    C = new THREE.Color();
  paths.forEach((_, i) => im.setColorAt(i, C.setScalar(0.6 + 0.6 * r())));
  im.count = paths.length;
  im.frustumCulled = false;
  im.userData.update = (t) => {
    paths.forEach((q, i) => {
      const k = (((t / LIFE + q.off) % 1) + 1) % 1,
        a = k * (F - 1),
        j = Math.min(F - 2, a | 0),
        m = a - j,
        x = q.p[j * 2] * (1 - m) + q.p[j * 2 + 2] * m,
        z = q.p[j * 2 + 1] * (1 - m) + q.p[j * 2 + 3] * m;
      O.position.set(x, swell(x, z, t) + 0.008, z);
      O.rotation.set(0, q.yaw + q.spin * k * 6.28, 0);
      O.scale.setScalar(q.s * step(0, 0.08, k) * (1 - step(0.92, 1, k)) + 1e-4);
      O.updateMatrix();
      im.setMatrixAt(i, O.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}

// ---------- waterfall ----------
/** The falling sheet. lip: {x, y, z, half} top edge facing +z, reach: how far it lands from the rock. */
export function makeFall(mood, { x, y, z, half, reach }) {
  const g = new THREE.PlaneGeometry(1, 1, 24, 32),
    P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) * 2,
      v = 0.5 - P.getY(i);
    P.setXYZ(
      i,
      x + u * half * (1 + v * 0.18),
      y * (1 - v ** 2) + 0.06 - v * 0.1,
      z - 0.7 + (v + 0.12) * reach + Math.cos(u * 1.4) * 0.25 + Math.sin(u * 7) * 0.08,
    );
  }
  g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uNoise: U.uNoise, uTime: U.uTime },
    vertexShader:
      'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime; varying vec2 u; varying vec3 w; ${mood.glsl}
void main(){ float d = 1. - u.y, y = pow(d, .62), t = uTime; float a = fbm(vec3(u.x * 4., y * 2.2 - t * .9, 1.), .01), b = fbm(vec3(u.x * 17., y * 2.8 - t * 1.25, 5.), .01), c = fbm(vec3(u.x * 48., y * 4. - t * 1.7, 9.), .01);
  float s = a * .34 + b * .36 + c * .30, edge = smoothstep(0., .16, u.x + (b - .5) * .16) * smoothstep(1., .84, u.x + (c - .5) * .16), al = smoothstep(.30, .56, s * edge + edge * mix(.24, .13, d));
  vec3 light = skyBase(vec3(0., .8, .6)) * .95 + mix(SUNC, vec3(1.), .55) * SUNK * .10 + .02; vec3 k = mix(vec3(.50, .62, .68), vec3(1.), smoothstep(.36, .64, b * .5 + c * .5)) * mix(.82, 1.12, smoothstep(.3, .7, c)) * light;
  al *= .94; if (al < .02) discard; gl_FragColor = vec4(air(k, cameraPosition, w), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const o = new THREE.Mesh(g, m);
  o.renderOrder = 6;
  return o;
}
/** Drops and mist. Each path is worked out on the graphics chip: y = y0 + v t - g t^2 / 2. Lives divide 8 s, so loops close. */
export function makeSpray(mood, count, seed, { x, y, z, half, reach }) {
  const r = rng(seed),
    O = [],
    V = [],
    S = [],
    put = (o, v, life, size, soft) => {
      O.push(...o);
      V.push(...v);
      S.push(r(), life, size, soft);
    },
    foot = z - 0.7 + reach * 1.12;
  for (let i = 0; i < count; i++) {
    const k = i / count,
      sx = (r() * 2 - 1) * half * 1.15;
    if (k < 0.62) {
      const a = (r() - 0.5) * 2.8,
        s = 0.4 + r() * 1.7,
        up = 1.5 + r() ** 2 * 3.8,
        life = 8 / Math.max(6, Math.round(8 / Math.min(1.33, (2 * up) / 9.8 + 0.08)));
      put([x + sx, 0.03, foot + (r() - 0.3) * 0.8], [Math.sin(a) * s, up, Math.cos(a) * s], life, 0.008 + r() ** 3 * 0.02, 0);
    } // splash crown
    else if (k < 0.95) {
      const f = r() * 0.8;
      put(
        [x + sx, y * (1 - f * f), z - 0.6 + f * reach],
        [(r() - 0.5) * 0.9, 0.2 + r() * 0.5, 0.5 + r() * 1.2],
        8 / (6 + ((r() * 3) | 0)),
        0.007 + r() ** 3 * 0.018,
        0,
      );
    } // torn off the sheet
    else
      put(
        [x + sx * 1.3, 0.2 + r() * 1.2, foot + r() * 1.8],
        [(r() - 0.5) * 0.7, 0.25 + r() * 0.45, 0.3 + r() * 0.6],
        8 / (2 + ((r() * 2) | 0)),
        0.7 + r() * 1.1,
        1,
      ); // mist
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, v, n] of [
    ['aO', O, 3],
    ['aV', V, 3],
    ['aS', S, 4],
  ])
    g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), n));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide, // turned along their speed, half of the drops face away and would be dropped
    uniforms: { uTime: U.uTime, uWind: U.uWind, uPix: { value: 0.0011 } },
    vertexShader: `uniform float uTime, uWind, uPix; attribute vec3 aO, aV; attribute vec4 aS; varying vec2 q; varying vec3 c; varying float al, so, hy; ${mood.air}
void main(){ float t = fract(uTime / aS.y + aS.x) * aS.y, k = t / aS.y; so = aS.w; q = position.xy; float gr = so > .5 ? .35 : 9.8; vec3 v = aV - vec3(0., gr * t, 0.), p = aO + aV * t - vec3(0., .5 * gr * t * t, 0.) + vec3(.9, 0., .3) * uWind * t * t * .12;
  vec4 mv = viewMatrix * vec4(p, 1.); vec3 vv = mat3(viewMatrix) * v; vec2 d = normalize(vv.xy + vec2(1e-4)); float sz = aS.z * (so > .5 ? .6 + k * 1.1 : 1.), w = max(sz, -mv.z * uPix); // never thinner than a pixel: fade instead
  float len = w + length(vv.xy) * .013; hy = (p.y + position.y * sz) / .9; mv.xy += so > .5 ? position.xy * sz : d * position.y * len + vec2(-d.y, d.x) * position.x * w;
  al = (so > .5 ? .05 * smoothstep(0., .25, k) : .8 * min(1., sz * sz / (w * w)) * smoothstep(0., .04, k)) * (1. - smoothstep(.75, 1., k)) * step(so > .5 ? -9. : -.02, p.y);
  float mu = max(dot(normalize(p - cameraPosition), SUN), 0.); c = skyBase(vec3(0., .7, .7)) * .95 + mix(SUNC, vec3(1.), .5) * SUNK * (.06 + .30 * pow(mu, 6.)) + .02; c = air(c, cameraPosition, p); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 q; varying vec3 c; varying float al, so, hy; void main(){ float r = dot(q, q), a = al * (so > .5 ? smoothstep(0., 1., hy) * (exp(-r * 3.2) - .04) : smoothstep(1., .25, r)); if (a < .004) discard; gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 7;
  return o;
}

// ---------- hanging cloth ----------
/**
 * Verlet cloth: points joined by fixed lengths, pinned along the rail and at a tie, pushed by gusts on its face.
 * Runs three 8 s cycles, keeps the last as a 3D texture of offsets, and blends its end into its start. side: 1 ties to the left, -1 to the right.
 */
export function hangCloth({ w = 1, h = 2.4, side = 1, tie = 0.4, wind = 1, seed = 1 } = {}) {
  const A = 13,
    B = 17,
    n = A * B,
    F = 64,
    dt = 1 / 64,
    P = new Float64Array(n * 3),
    O = new Float64Array(n * 3),
    R = new Float64Array(n * 3),
    pin = new Float64Array(n),
    links = [],
    r = rng(seed),
    ph = r() * 6.28;
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const c = j * A + i;
      R.set([(i / (A - 1)) * w, -(j / (B - 1)) * h, 0], c * 3);
    }
  P.set(R);
  const join = (a, b, k) => {
    const L = Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1]) * 1.012;
    links.push([a, b, L, k]);
  };
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const c = j * A + i;
      if (i < A - 1) join(c, c + 1, 0.5);
      if (j < B - 1) join(c, c + A, 0.5);
      if (i < A - 1 && j < B - 1) {
        join(c, c + A + 1, 0.2);
        join(c + 1, c + A, 0.2);
      }
      if (i < A - 2) join(c, c + 2, 0.12);
      if (j < B - 2) join(c, c + 2 * A, 0.12);
    }
  const jt = Math.round(0.62 * (B - 1)),
    px = side > 0 ? 0.02 * w : 0.98 * w,
    tx = (i) => px + (R[(jt * A + i) * 3] - px) * tie;
  const gust = (t) =>
    0.5 +
    0.5 * Math.sin((6.28318 * t) / 8 + ph) +
    0.35 * Math.sin((6.28318 * 3 * t) / 8 + ph * 2) +
    0.2 * Math.sin((6.28318 * 7 * t) / 8 + ph * 3);
  O.set(P);
  const keep = new Float32Array(n * F * 4),
    STEPS = 512;
  for (let q = 0; q < STEPS * 3; q++) {
    const t = (q % STEPS) * dt,
      pull = Math.min(1, q / 200),
      g = gust(t) * wind;
    for (let c = 0; c < n; c++) {
      const i = c % A,
        j = (c / A) | 0,
        a = c * 3;
      // wind pushes on the face, so it needs the normal here
      const l = (i ? c - 1 : c) * 3,
        m = (i < A - 1 ? c + 1 : c) * 3,
        u = (j ? c - A : c) * 3,
        d = (j < B - 1 ? c + A : c) * 3;
      let nx = (P[m + 1] - P[l + 1]) * (P[d + 2] - P[u + 2]) - (P[m + 2] - P[l + 2]) * (P[d + 1] - P[u + 1]),
        ny = (P[m + 2] - P[l + 2]) * (P[d] - P[u]) - (P[m] - P[l]) * (P[d + 2] - P[u + 2]),
        nz = (P[m] - P[l]) * (P[d + 1] - P[u + 1]) - (P[m + 1] - P[l + 1]) * (P[d] - P[u]);
      const L = Math.hypot(nx, ny, nz) || 1;
      nx /= L;
      ny /= L;
      nz /= L;
      const vx = P[a] - O[a],
        vy = P[a + 1] - O[a + 1],
        vz = P[a + 2] - O[a + 2],
        f =
          (nx * (0.35 * g - vx / dt) + ny * (-vy / dt) + nz * (0.9 * g * (0.7 + 0.5 * Math.sin(j * 0.5 - t * 1.571 + i * 0.4)) - vz / dt)) *
          1.6,
        acc = [nx * f, ny * f - 9.8, nz * f];
      for (let k = 0; k < 3; k++) {
        const v = P[a + k] - O[a + k];
        O[a + k] = P[a + k];
        P[a + k] += v * 0.985 + acc[k] * dt * dt;
      }
    }
    for (let it = 0; it < 7; it++) {
      for (const [a, b, L, k] of links) {
        const x = P[b * 3] - P[a * 3],
          y = P[b * 3 + 1] - P[a * 3 + 1],
          z = P[b * 3 + 2] - P[a * 3 + 2],
          d = Math.hypot(x, y, z) || 1e-6,
          s = ((d - L) / d) * k;
        P[a * 3] += x * s;
        P[a * 3 + 1] += y * s;
        P[a * 3 + 2] += z * s;
        P[b * 3] -= x * s;
        P[b * 3 + 1] -= y * s;
        P[b * 3 + 2] -= z * s;
      }
      for (let i = 0; i < A; i++) {
        const a = i * 3;
        P[a] = R[a];
        P[a + 1] = R[a + 1];
        P[a + 2] = 0;
        const c = (jt * A + i) * 3;
        if (tie < 1) {
          P[c] += (tx(i) - P[c]) * 0.5 * pull;
          P[c + 2] += (Math.sin(i * 2.4) * 0.03 - P[c + 2]) * 0.5 * pull;
        }
      }
    }
    if (q >= STEPS * 2 && Number.isInteger((q - STEPS * 2) / (STEPS / F))) {
      const f = (q - STEPS * 2) / (STEPS / F);
      for (let c = 0; c < n * 3; c++) keep[(f * n + ((c / 3) | 0)) * 4 + (c % 3)] = P[c] - R[c];
    }
  }
  // close the last small gap: spread what differs after one cycle over the last quarter
  const gap = new Float32Array(n * 3);
  for (let c = 0; c < n * 3; c++) {
    const k = ((c / 3) | 0) * 4 + (c % 3);
    gap[c] = P[c] - R[c] - keep[k];
    for (let f = (F * 3) / 4; f < F; f++) keep[f * n * 4 + k] -= gap[c] * ((f - (F * 3) / 4 + 1) / (F / 4 + 1));
  }
  const half = new Uint16Array(keep.length);
  for (let i = 0; i < keep.length; i++) half[i] = THREE.DataUtils.toHalfFloat(keep[i]);
  const tex = new THREE.Data3DTexture(half, A, B, F);
  tex.type = THREE.HalfFloatType;
  tex.format = THREE.RGBAFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  // the mesh is finer than the simulation and brings its own pleats
  const g = new THREE.PlaneGeometry(w, h, 110, 60).translate(w / 2, -h / 2, 0),
    Q = g.attributes.position;
  for (let i = 0; i < Q.count; i++) {
    const u = Q.getX(i) / w,
      v = -Q.getY(i) / h;
    Q.setZ(
      i,
      (Math.sin(u * 6.283 * 7 + Math.sin(v * 3 + seed) * 0.5) * 0.032 + Math.sin(u * 6.283 * 3.3 + v * 1.4) * 0.018) * (0.75 + 0.25 * v),
    );
  }
  g.computeVertexNormals();
  return { geometry: g, tex, A, B, w, h, info: { biggestGap: +Math.max(...gap.map(Math.abs)).toFixed(3) } };
}

// ---------- a small rowing boat ----------
export function makeBoat(real, { len = 3.6, beam = 1.3, lamp = 0 } = {}) {
  const G = new THREE.Group(),
    wood = real({ color: '#8b6a4a', roughness: 0.62, side: THREE.DoubleSide }, { pattern: 'wood', axis: 'z', scale: 1.2, bump: 1.3 }),
    pale = real({ color: '#a98a63', roughness: 0.6 }, { pattern: 'wood', axis: 'x', bump: 1.1 });
  const at = (s, a, k = 1) => {
    const b = Math.pow(Math.max(0, 1 - Math.abs(s) ** 2.6), 0.62) * beam * 0.5 * k,
      top = 0.36 + s * s * 0.2,
      d = 0.54 * (1 - 0.35 * s * s) * k;
    return [Math.sin(a) * b, top - Math.cos(a) * d * Math.pow(Math.max(0, Math.cos(a)), 0.12), s * len * 0.5 * k];
  };
  const shell = (k, m) => {
    const N = 48,
      M = 18,
      pos = [],
      uv = [],
      ix = [];
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= M; j++) {
        pos.push(...at((i / N) * 2 - 1, ((j / M) * 2 - 1) * 1.5708, k));
        uv.push(i / N, j / M);
        if (i < N && j < M) {
          const c = i * (M + 1) + j;
          ix.push(c, c + 1, c + M + 1, c + 1, c + M + 2, c + M + 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    G.add(o);
  };
  shell(1, wood);
  shell(0.955, pale);
  for (const s of [-1, 1]) {
    const pts = [...Array(33)].map((_, i) => new THREE.Vector3(...at((i / 32) * 2 - 1, s * 1.5708, 0.985)));
    G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.026, 8), wood));
  }
  const box = (w, h, d, x, y, z, m = pale, ry = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    G.add(o);
    return o;
  };
  // half width of the hull at height y, to cut boards and seats so that they end inside it
  const inside = (s, y) => {
    const top = 0.36 + s * s * 0.2,
      d = 0.54 * (1 - 0.35 * s * s),
      c = Math.min(1, Math.max(0, (top - y) / d)) ** (1 / 1.12);
    return Math.sqrt(1 - c * c) * Math.pow(Math.max(0, 1 - Math.abs(s) ** 2.6), 0.62) * beam * 0.5 * 0.93;
  };
  for (let i = -3; i <= 3; i++) {
    let s = 0.8;
    while (s > 0.05 && inside(s, 0.05) < Math.abs(i) * 0.125 + 0.06) s -= 0.02;
    box(0.115, 0.02, len * s, i * 0.125, 0.07, 0);
  } // floor boards stay above the water line, or the lake shows inside
  for (const z of [-0.85, 0.1, 0.95]) box(inside((Math.abs(z) + 0.12) / (len / 2), 0.25) * 2, 0.035, 0.24, 0, 0.27, z);
  for (const s of [-1, 1]) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 2.1, 10), pale);
    o.rotation.set(Math.PI / 2 - 0.05, 0, s * 0.05);
    o.position.set(s * 0.27, 0.34, 0.1);
    G.add(o);
  }
  if (lamp) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.75, 10), wood);
    post.position.set(0, 0.8, -len * 0.42);
    G.add(post);
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 24, 16).scale(1, 1.25, 1),
      new THREE.MeshStandardMaterial({ color: '#2a1a0c', emissive: '#ff9a45', emissiveIntensity: 5 }),
    );
    l.position.set(0, 1.14, -len * 0.42);
    G.add(l);
    const q = new THREE.PointLight('#ff9d4d', lamp * 6, 12, 2);
    q.position.set(0, 1.12, -len * 0.38);
    G.add(q);
  }
  G.traverse((o) => {
    if (o.isMesh && !o.material.emissiveIntensity) o.castShadow = o.receiveShadow = true;
  });
  G.userData = { len, beam };
  return G;
}
