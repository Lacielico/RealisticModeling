// A waterfall made from its cause: a stepped cliff first, then hundreds of streams dropped over its lip and followed down.
// They speed up, strike ledges, spread and tear. Those recorded paths carry the strands and the drops, so the water breaks
// exactly where there is rock. All patterns make whole turns in 8 s, so film loops close.
import * as THREE from 'three';
import { U } from './core.js';
import { rng, noise2, step } from './nature.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t;
const hash = (a, b, c) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Cracked blocks: a random value and tilt for each, the place inside it, and how near its edge (e near 0 = crack). */
function cells(x, y, k) {
  const X = Math.floor(x),
    Y = Math.floor(y);
  let a = 9,
    b = 9,
    ix = 0,
    iy = 0,
    cx = 0,
    cy = 0;
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const px = x - (X + i + 0.15 + 0.7 * hash(X + i, Y + j, k)),
        py = y - (Y + j + 0.15 + 0.7 * hash(X + i, Y + j, k + 5)),
        d = Math.max(Math.abs(px), Math.abs(py)) * 0.7 + Math.hypot(px, py) * 0.3;
      if (d < a) {
        b = a;
        a = d;
        ix = X + i;
        iy = Y + j;
        cx = px;
        cy = py;
      } else if (d < b) b = d;
    }
  return { r: hash(ix, iy, k + 9), t: hash(ix, iy, k + 13) - 0.5, q: hash(ix, iy, k + 17) - 0.5, e: b - a, cx, cy };
}

/**
 * The rock and the paths of the water. land(x, z): ground height. fall: {x, y, z, half}: middle, height, about where the wall stands
 * (it faces +z), half width of the main stream. streams: how many to follow (760 strong card, 260 weak).
 */
export function makeCliff(land, { x: X0, y: H, z: Z0, half }, seed, { streams = 760, fine = true } = {}) {
  const HALF = 30,
    DX = 0.14,
    DY = 0.13,
    Y0 = -1.8,
    NX = Math.round((HALF * 2) / DX) + 1,
    NY = Math.ceil((H + 4 - Y0) / DY),
    N = noise2(seed),
    n = N.n,
    k0 = H / 17,
    X = (i) => X0 - HALF + i * DX;
  const smoothed = (f, w) => {
    const o = new Float32Array(NX);
    for (let i = 0; i < NX; i++) {
      let s = 0;
      for (let q = -w; q <= w; q++) s += f[clamp(i + q, 0, NX - 1)];
      o[i] = s / (2 * w + 1);
    }
    return o;
  };
  // where the old hillside starts to climb, and how high the wall must be. Set the height yourself: a river bed leaves a notch here
  const start = [...Array(NX)].map((_, i) => {
      let z = Z0 + 9;
      while (z > Z0 - 12 && land(X(i), z) < 2.4) z -= 0.25;
      return z;
    }),
    line = smoothed(start, 14);
  const high = [...Array(NX)].map((_, i) => {
      let m = 0;
      for (const d of [2, 3, 5]) m = Math.max(m, land(X(i), line[i] - d));
      const u = Math.abs(X(i) - X0);
      return Math.max(m, (H + 1.1 * step(half * 1.1, half * 2.2, u) + 0.7 * n(X(i) * 0.2, 3)) * (1 - step(20, 29, u)));
    }),
    tops = smoothed(high, 7).map((v, i) => v + 0.2 + 0.3 * n(X(i) * 0.8, 8));
  // the wall must stand in front of the hillside at every height, or soft ground shows through the rock
  const hill = new Float32Array(NX * NY);
  for (let i = 0; i < NX; i++)
    for (let q = -4; q < 7; q += 0.25) {
      const J = Math.min(NY - 1, Math.floor((land(X(i), line[i] + q) - Y0) / DY));
      for (let j = Math.round((2.2 - Y0) / DY); j <= J; j++) hill[i * NY + j] = Math.max(hill[i * NY + j], q);
    }

  // ---------- how far the rock stands out, at every height: ledges, two sizes of blocks, fine noise ----------
  const LEDGES = [
      [13.4, 1.25],
      [9, 1.3],
      [5.2, 1.6],
      [2, 1.1],
    ],
    R = new Float32Array(NX * NY);
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NY; j++) {
      const x = X(i),
        y = Y0 + j * DY,
        u = x - X0,
        worn = 1 - 0.25 * Math.exp(-((u / (half * 1.4)) ** 2)),
        wx = x + n(y * 0.5, x * 0.3) * 0.35 + n(y * 2.3, x * 1.5) * 0.1,
        wy = y + n(x * 0.4, y * 0.3) * 0.35 + n(x * 2.6, y * 1.8) * 0.09;
      let o = 0.35;
      LEDGES.forEach(([h, a], k) => {
        const c = Math.floor((x + n(x * 0.3, k * 5) * 1.4) / 1.8),
          hh = h * k0 + n(x * 0.18, k * 7 + 2) * 0.9 + (hash(c, k, 3) - 0.5) * 0.8;
        o += a * (0.45 + 0.54 * hash(c, k, 4) + 0.5 * Math.abs(n(x * 0.3, k * 3 + 1))) * step(hh + 0.18, hh - 0.24, y);
      });
      const A = cells(wx / 1.75, wy / 2.2, 1),
        B = cells(wx / 0.68, wy / 0.95, 2);
      o +=
        (A.r * 1.2 + A.t * A.cx * 1.35 + A.q * A.cy * 1.05 - 0.5 * (1 - step(0, 0.07, A.e))) * worn +
        (B.r * 0.44 + B.t * B.cx * 0.65 + B.q * B.cy * 0.5 - 0.18 * (1 - step(0, 0.1, B.e))) * worn +
        N.fbm(x * 1.2, y * 1.2, 5) * 0.26 +
        0.6 * step(1, -0.7, y) -
        4 * step(24, 29.5, Math.abs(u));
      let b = 0;
      for (let q = -4; q <= 4; q++) b = Math.max(b, hill[clamp(i + q, 0, NX - 1) * NY + j]);
      R[i * NY + j] = o + Math.min(b, 5) * (1 - step(22, 28, Math.abs(u)));
    }
  const at = (F, x, y) => {
      const a = clamp((x - X0 + HALF) / DX, 0, NX - 1.001),
        b = clamp((y - Y0) / DY, 0, NY - 1.001),
        i = a | 0,
        j = b | 0,
        c = i * NY + j;
      return mix(mix(F[c], F[c + 1], b - j), mix(F[c + NY], F[c + NY + 1], b - j), a - i);
    },
    along = (F, x) => {
      const a = clamp((x - X0 + HALF) / DX, 0, NX - 1.001),
        i = a | 0;
      return mix(F[i], F[i + 1], a - i);
    };
  const rock = (x, y) => at(R, x, y),
    face = (x) => along(line, x),
    top = (x) => along(tops, x);

  // ---------- drop streams over the lip and follow each one ----------
  const r = rng(seed + 77),
    paths = [],
    hits = [],
    wet = new Float32Array(NX * NY),
    RUNS = [
      [0, half, 0.76],
      [-half * 0.6, half * 0.4, 0.08],
      [half * 1.62, half * 0.2, 0.06],
      [-half * 1.9, half * 0.14, 0.05],
      [half * 3, half * 0.11, 0.05],
    ];
  for (let k = 0; k < streams; k++) {
    let q = r(),
      run = RUNS[0];
    for (const m of RUNS) {
      if (q < m[2]) {
        run = m;
        break;
      }
      q -= m[2];
    }
    const c = (r() + r() - 1) * 0.55 + (r() - 0.5) * 0.9,
      P = [];
    // start close to the lip, or the stream shows in the air behind it
    let x = X0 + run[0] + (c + 0.085 * Math.sin(c * 17 + 1) + 0.03 * Math.sin(c * 41)) * run[1],
      y = top(x) + 0.1,
      o = rock(x, y - 0.3) - 0.9,
      vo = 1.3 + r() * 0.9,
      vy = 0,
      vx = (r() - 0.5) * 0.25,
      broken = 0,
      most = 2,
      done = false;
    const edge = o + 0.8,
      dt = 1 / 60;
    for (let s = 0; s < 420; s++) {
      if (s % 3 === 0) P.push([x, y, face(x) + o, broken]);
      if (o < edge && !broken && y > top(x) - 0.2) {
        o += vo * dt;
        x += vx * dt;
        y = top(x) + 0.1;
        continue;
      }
      const drag = 0.055 * Math.hypot(vo, vy, vx); // gives about 13 m/s at most
      vy -= (9.8 + drag * vy) * dt;
      vo -= drag * vo * dt * 0.6;
      vx -= drag * vx * dt;
      o += vo * dt;
      y += vy * dt;
      x += vx * dt;
      const w = rock(x, y) + 0.07;
      if (o - w < 0.6 && y < top(x)) {
        const a = Math.round((x - X0 + HALF) / DX),
          b = Math.round((y - Y0) / DY);
        if (a > 0 && a < NX && b > 0 && b < NY) wet[a * NY + b] += 0.5 * (760 / streams);
      }
      if (o < w) {
        const slope = clamp((rock(x, y - 0.14) - rock(x, y + 0.14)) / 0.28, -1, 6),
          L = Math.hypot(1, slope),
          a = 1 / L,
          b = slope / L,
          vn = vo * a + vy * b;
        o = Math.min(w, o + 0.4);
        if (vn < 0) {
          const e = vn < -3 ? 0.08 + 0.26 * r() : 0;
          vo -= (1 + e) * vn * a;
          vy -= (1 + e) * vn * b;
          vx += (r() - 0.5) * -vn * 0.42;
          if (vn < -2.2) {
            hits.push([x, y, face(x) + o, -vn]);
            broken = Math.min(1, broken + 0.14 * -vn);
          }
          vo = Math.min(vo * 0.985, most);
          vy *= 0.985; // without this limit water leaves the ledges in long arcs
          if (vn < -2.2) most = 0.6 + r() * r() * 1.4;
        }
        vx = clamp(vx - clamp((rock(x + 0.2, y) - rock(x - 0.2, y)) / 0.4, -2, 2) * 3.2 * dt, -1.1, 1.1); // pushed into the hollows
        vo = Math.max(vo, 0.5);
      }
      if (y < 0.02) {
        P.push([x, 0.02, face(x) + o, broken]);
        done = true;
        break;
      }
    }
    // a stream that wandered far along a ledge would draw a hook
    if (!done || Math.abs(P[P.length - 1][0] - P[0][0]) > 2 || P.length < 4) continue;
    for (let e = 0; e < 2; e++)
      for (let i = 1; i < P.length - 1; i++) for (const c of [0, 1, 2]) P[i][c] = P[i][c] * 0.5 + (P[i - 1][c] + P[i + 1][c]) * 0.25;
    paths.push({ P, thin: run !== RUNS[0] });
  }
  const blur = (F, w) => {
    const A = new Float32Array(F.length),
      B = new Float32Array(F.length),
      m = 2 * w + 1;
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NY; j++) {
        let s = 0;
        for (let q = -w; q <= w; q++) s += F[clamp(i + q, 0, NX - 1) * NY + j];
        A[i * NY + j] = s / m;
      }
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NY; j++) {
        let s = 0;
        for (let q = -w; q <= w; q++) s += A[i * NY + clamp(j + q, 0, NY - 1)];
        B[i * NY + j] = s / m;
      }
    return B;
  };
  const W = blur(wet, 4),
    S = blur(R, 4);

  // ---------- the mesh. aRock: how wet, and how open to the sky (rock behind its surroundings is a dark crack) ----------
  const sk = fine ? 1 : 2,
    nx = Math.floor((NX - 1) / sk),
    ny = fine ? 110 : 55,
    cap = 8,
    P = [],
    K = [],
    ix = [],
    m = ny + cap + 1;
  for (let i = 0; i <= nx; i++) {
    const x = X(i * sk),
      t = top(x),
      f = face(x);
    for (let j = 0; j < m; j++) {
      if (j <= ny) {
        const y = mix(Y0, t, j / ny);
        P.push(x, y, f + rock(x, y));
        K.push(1 - Math.exp(-at(W, x, y) * 3), clamp(0.62 + (rock(x, y) - at(S, x, y)) * 2.6, 0.12, 1));
      } else {
        const b = (j - ny) / cap,
          z = f + rock(x, t) - b * 6;
        P.push(x, mix(t + 0.08 * Math.sin(b * 9 + x), land(x, z) - 0.4, b * b), z);
        K.push(step(half * 1.3, half, Math.abs(x - X0)), 1);
      }
      if (i < nx && j < m - 1) {
        const c = i * m + j;
        ix.push(c, c + m, c + 1, c + 1, c + m, c + m + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aRock', new THREE.Float32BufferAttribute(K, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // plants hold on where a ledge is flat enough and stays dry. Their own random numbers, so nothing else in the scene moves
  const p = rng(seed + 78),
    perches = [];
  for (let k = 0; k < 9000 && perches.length < 44; k++) {
    const u = (p() - 0.5) * 48,
      x = X0 + u,
      y = 1.6 + p() * (H - 2);
    if (Math.abs(u) < half * 1.2 || y > top(x) - 0.6) continue;
    const s = (rock(x, y - 0.16) - rock(x, y + 0.2)) / 0.36;
    if (s < 1.6 || at(W, x, y) > 0.02 || perches.some((q) => Math.hypot(q[0] - x, q[1] - y) < 1.3)) continue;
    perches.push([x, y + 0.04, face(x) + rock(x, y + 0.2) + 0.12]);
  }
  for (let u = -25; u < 25; u += 0.7 + p() * 1.3)
    if (Math.abs(u) > half * 1.25) perches.push([X0 + u, top(X0 + u) - 0.04, face(X0 + u) + rock(X0 + u, top(X0 + u)) - 0.15 - p() * 0.6]);
  const feet = paths.map((q) => q.P[q.P.length - 1]),
    main = feet.filter((_, i) => !paths[i].thin),
    mean = (c) => main.reduce((s, f) => s + f[c], 0) / Math.max(1, main.length);
  return {
    geometry: g,
    paths,
    hits,
    feet,
    perches,
    top,
    foot: { x: mean(0), z: mean(2), half },
    /** true inside the rock, to keep trees, grass and river water out of it */
    inside: (x, y, z, pad = 0) =>
      Math.abs(x - X0) < HALF - 2 && y < top(x) + pad && z < face(x) + rock(x, clamp(y, Y0, top(x))) + pad && z > face(x) - 5,
    info: { streams: paths.length, hits: hits.length },
  };
}

/** Small picture of soft noise that repeats on both sides, so the pattern can turn endlessly. */
function strandNoise() {
  const S = 256,
    r = rng(5),
    d = new Uint8Array(S * S * 4),
    sum = new Float32Array(S * S);
  for (let o = 0, f = 8, a = 0.5; o < 4; o++, f *= 2, a *= 0.55) {
    const g = [...Array(f * f)].map(() => r());
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const u = (x / S) * f,
          v = (y / S) * f,
          i = u | 0,
          j = v | 0,
          w = (t) => t * t * (3 - 2 * t),
          q = (a, b) => g[((j + b) % f) * f + ((i + a) % f)];
        sum[y * S + x] += a * mix(mix(q(0, 0), q(1, 0), w(u - i)), mix(q(0, 1), q(1, 1), w(u - i)), w(v - j));
      }
  }
  const all = [...sum].sort((a, b) => a - b),
    lo = all[(all.length * 0.01) | 0],
    hi = all[(all.length * 0.99) | 0];
  for (let i = 0; i < S * S; i++) {
    d.fill(clamp(((sum[i] - lo) / (hi - lo)) * 255, 0, 255), i * 4, i * 4 + 4);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The water: soft strands along every path, and thousands of drops riding the same paths. */
export function makeFalling(mood, cliff, seed, { drops: count = 26000 } = {}) {
  const r = rng(seed + 31),
    P = [],
    D = [],
    A = [],
    B = [],
    ix = [],
    wob = noise2(seed + 4).n,
    paths = cliff.paths;
  // sky light on shaded water is mixed toward grey: pure sky colour turns it bright blue
  const wash = `vec3 wash(vec3 w, float thin){ float mu = max(dot(normalize(w - cameraPosition), SUN), 0.); vec3 sk = skyBase(vec3(0., .8, .6)) * .72 + skyBase(vec3(.7, .3, .2)) * .36; sk = mix(sk, vec3(dot(sk, vec3(.3, .55, .15))), .5); return sk + mix(SUNC, vec3(1.), .5) * SUNK * (.055 + .20 * thin * pow(mu, 3.)) + .015; }`,
    END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  let base = 0;
  for (const p of paths.slice().sort((a, b) => a.P[a.P.length >> 1][2] - b.P[b.P.length >> 1][2])) {
    const N = p.P.length,
      w0 = (0.035 + r() ** 3 * 0.24) * (p.thin ? 0.62 : 1) * (paths.length < 400 ? 1.4 : 1),
      id = r(),
      op = 0.16 + 0.6 * r() ** 1.4;
    for (let i = 0; i < N; i++) {
      const a = p.P[Math.max(i - 1, 0)],
        b = p.P[Math.min(i + 1, N - 1)],
        c = p.P[i],
        w = w0 * (0.75 + 0.9 * c[3] + 0.25 * wob(i * 0.4, id * 50));
      for (const s of [-1, 1]) {
        P.push(c[0], c[1], c[2]);
        D.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        A.push(s, i * 0.05, w, id);
        B.push(c[3], op, i / (N - 1));
      }
      if (i < N - 1) {
        const q = base + i * 2;
        ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    base += N * 2;
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v, n] of [
    ['position', P, 3],
    ['aT', D, 3],
    ['aA', A, 4],
    ['aB', B, 3],
  ])
    g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  g.setIndex(ix);
  // two layers: a darker, bluer, even sheet first, then white crests with real gaps on top. One layer alone averages to flat grey-white
  const noise = strandNoise(),
    layer = (sheet) =>
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          defines: sheet ? { SHEET: 1 } : {},
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: U.uTime, tN: { value: noise } },
          vertexShader:
            'attribute vec3 aT, aB; attribute vec4 aA; varying vec4 a; varying vec3 b, w; void main(){ a = aA; b = aB; vec3 v = normalize(cameraPosition - position), s = normalize(cross(normalize(aT + vec3(0., -1e-4, 0.)), v)); w = position + s * aA.x * aA.z; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
          fragmentShader: `uniform float uTime; uniform sampler2D tN; varying vec4 a; varying vec3 b, w; ${mood.air} ${wash}
void main(){
  // the pattern is tied to travel time, not to distance, so it stretches as the water speeds up; whole turns in 8 s
  float v = (a.y - uTime) * .125, x = a.x * a.z, k = a.w * 17.; float n1 = texture2D(tN, vec2(k + x * .3, v + a.w)).r, n2 = texture2D(tN, vec2(k * 1.7 + x * 1.1, v * 3. + a.w * 3.)).r, n3 = texture2D(tN, vec2(k * 2.3 + x * 3., v * 7.)).r;
  // the finest streaks share one pattern at one place. With a pattern each, thirty strands behind each other cancel out
  n3 = mix(n3, texture2D(tN, vec2(w.x * .55, v * 7.)).r, .7);
  float n = n1 * .30 + n2 * .38 + n3 * .32, tear = mix(.50, .66, smoothstep(.03, .7, b.z)) - b.x * .04, body = 1. - a.x * a.x;
  float al = smoothstep(tear, tear + .17, n * (.55 + .45 * body) + body * .10) * smoothstep(0., .55, body + (n3 - .5) * .7) * b.y * smoothstep(0., .10, b.z);
  #ifdef SHEET
    al = smoothstep(0., .8, body) * smoothstep(.30, .62, n1 * .6 + n3 * .4) * b.y * .55 * smoothstep(0., .10, b.z) * (1. - .45 * b.z); if (al < .01) discard; gl_FragColor = vec4(air(vec3(.26, .36, .45) * (.7 + .5 * n3) * wash(w, .2), cameraPosition, w), al);
  #else
  if (al < .01) discard; vec3 c = mix(vec3(.46, .56, .63), vec3(1.), smoothstep(.36, .60, n2 * .5 + n3 * .5 + b.x * .08)) * (.62 + .60 * n3) * mix(.50, 1.08, fract(a.w * 57.)) * wash(w, 1. - body * .5); gl_FragColor = vec4(air(c, cameraPosition, w), al * .92);
  #endif
  ${END}`,
        }),
      ),
    strands = new THREE.Group(),
    sheet = layer(true),
    crests = layer(false);
  sheet.renderOrder = 5.5;
  crests.renderOrder = 6;
  sheet.frustumCulled = crests.frustumCulled = false;
  strands.add(sheet, crests);

  // drops: each looks up its place on a path, wanders further off it after every hit, and streaks along its speed
  const K = 64,
    H = paths.length,
    d = new Float32Array(K * H * 4);
  paths.forEach(({ P }, j) => {
    for (let i = 0; i < K; i++) {
      const t = (i / (K - 1)) * (P.length - 1),
        a = P[Math.floor(t)],
        b = P[Math.min(Math.floor(t) + 1, P.length - 1)];
      for (let q = 0; q < 4; q++) d[(j * K + i) * 4 + q] = mix(a[q], b[q], t % 1);
    }
  });
  const tex = new THREE.DataTexture(d, K, H, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const I = [],
    O = [],
    q = new THREE.InstancedBufferGeometry(),
    gs = () => (r() + r() + r() - 1.5) * 1.2;
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < count; i++) {
    const j = (r() * H) | 0,
      time = (paths[j].P.length - 1) * 0.05;
    I.push(j, r(), 8 / Math.max(1, Math.floor(8 / time)), time);
    O.push(gs(), gs(), gs(), 0.008 + r() ** 3 * 0.022);
  }
  q.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(I), 4));
  q.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(O), 4));
  q.instanceCount = count;
  const drops = new THREE.Mesh(
    q,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, tPath: { value: tex } },
      vertexShader: `uniform float uTime; uniform highp sampler2D tPath; attribute vec4 aI, aO; varying vec2 q; varying vec3 c; varying float al; ${mood.air} ${wash}
vec4 on(float t){ float f = clamp(t / aI.w, 0., 1.) * 63., i = floor(f); int y = int(aI.x + .5); return mix(texelFetch(tPath, ivec2(int(i), y), 0), texelFetch(tPath, ivec2(min(int(i) + 1, 63), y), 0), f - i); }
void main(){ float t = fract(uTime / aI.z + aI.y) * aI.z, k = t / aI.w; vec4 A = on(t), B = on(t + .04); vec3 vel = (B.xyz - A.xyz) / .04, p = A.xyz + aO.xyz * vec3(.10, .05, .08) * (.5 + 1.2 * k + 2.4 * A.w); p.z += .04 + .08 * A.w;
  vec4 mv = viewMatrix * vec4(p, 1.); vec3 vv = mat3(viewMatrix) * vel; vec2 d = normalize(vv.xy + vec2(1e-4)); float w = max(aO.w, -mv.z * .00075), len = w + length(vv.xy) * .013; q = position.xy; mv.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * w;
  al = min(1., aO.w * aO.w / (w * w)) * smoothstep(.02, .14, k) * step(k, 1.) * mix(.12, .50, A.w); c = air(wash(p, 1.) * 1.06, cameraPosition, p); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 q; varying vec3 c; varying float al; void main(){ float a = al * smoothstep(1., .15, dot(q, q)); if (a < .01) discard; gl_FragColor = vec4(c, a);
  ${END}`,
    }),
  );
  drops.renderOrder = 7;
  drops.frustumCulled = false;
  return { strands, drops };
}
