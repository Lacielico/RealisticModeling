// Land carved by rain, trees that grow toward light, grass, stones, fish and drifting things.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { real } from './materials.js';
import { U } from './core.js';

export const rng = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function noise2(seed) {
  const r = rng(seed),
    P = new Uint8Array(512),
    G = [];
  for (let i = 0; i < 256; i++) {
    P[i] = i;
    const a = r() * 6.283;
    G.push([Math.cos(a), Math.sin(a)]);
  }
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [P[i], P[j]] = [P[j], P[i]];
  }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const n = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      w = (t) => t * t * t * (t * (t * 6 - 15) + 10),
      d = (p, q) => {
        const g = G[P[((i + p) & 255) + P[(j + q) & 255]]];
        return g[0] * (a - p) + g[1] * (b - q);
      };
    return mix(mix(d(0, 0), d(1, 0), w(a)), mix(d(0, 1), d(1, 1), w(a)), w(b)) * 1.5;
  };
  return {
    n,
    fbm: (x, y, o = 5) => {
      let s = 0,
        a = 0.5;
      for (let i = 0; i < o; i++) {
        s += a * n(x, y);
        x = x * 2.03 + 11;
        y = y * 2.03 + 5;
        a *= 0.5;
      }
      return s;
    },
    ridge: (x, y, o = 6) => {
      let s = 0,
        a = 0.5,
        p = 1;
      for (let i = 0; i < o; i++) {
        let v = 1 - Math.abs(n(x, y));
        v *= v * p;
        p = v;
        s += a * v;
        x = x * 2.05 + 7;
        y = y * 2.05 + 3;
        a *= 0.5;
      }
      return s;
    },
  };
}

/** Rain drops run downhill, pick up soil where they speed up and drop it where they slow down. h: n x n heights in cells. */
export function erode(
  h,
  n,
  drops,
  seed,
  { inertia = 0.06, capacity = 4, erosion = 0.32, deposit = 0.28, evaporate = 0.018, life = 34, radius = 2 } = {},
) {
  const r = rng(seed),
    brush = [];
  let sum = 0;
  for (let y = -radius; y <= radius; y++)
    for (let x = -radius; x <= radius; x++) {
      const w = Math.max(0, radius + 0.5 - Math.hypot(x, y));
      if (w) {
        brush.push([y * n + x, w]);
        sum += w;
      }
    }
  brush.forEach((b) => (b[1] /= sum));
  const slope = (x, y) => {
    const i = x | 0,
      j = y | 0,
      a = x - i,
      b = y - j,
      k = j * n + i,
      A = h[k],
      B = h[k + 1],
      C = h[k + n],
      D = h[k + n + 1];
    return [mix(B - A, D - C, b), mix(C - A, D - B, a), mix(mix(A, B, a), mix(C, D, a), b)];
  };
  for (let q = 0; q < drops; q++) {
    let x = 3 + r() * (n - 8),
      y = 3 + r() * (n - 8),
      dx = 0,
      dy = 0,
      v = 1,
      w = 1,
      s = 0;
    for (let t = 0; t < life; t++) {
      const i = x | 0,
        j = y | 0,
        a = x - i,
        b = y - j,
        [gx, gy, z] = slope(x, y);
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const nx = x + dx,
        ny = y + dy;
      if (nx < 3 || ny < 3 || nx > n - 5 || ny > n - 5) break;
      const dz = slope(nx, ny)[2] - z,
        cap = Math.max(-dz, 0.01) * v * w * capacity,
        k = j * n + i;
      if (s > cap || dz > 0) {
        const d = dz > 0 ? Math.min(dz, s) : (s - cap) * deposit;
        s -= d;
        h[k] += d * (1 - a) * (1 - b);
        h[k + 1] += d * a * (1 - b);
        h[k + n] += d * (1 - a) * b;
        h[k + n + 1] += d * a * b;
      } else {
        const d = Math.min((cap - s) * erosion, -dz);
        s += d;
        for (const [o, f] of brush) h[k + o] -= d * f;
      }
      v = Math.sqrt(Math.max(0, v * v - dz * 4));
      w *= 1 - evaporate;
      x = nx;
      y = ny;
    }
  }
}

/** A valley with a lake in the middle and hills around it. Returns the mesh, a height lookup and a height map for the water. */
export function makeLand(
  seed,
  T,
  { size = 320, lake = 34, hills = 46, level = 0, snow = false, caustics = true, dry = false, river = null } = {},
) {
  const n = T.grid,
    N = noise2(seed),
    cell = size / (n - 1),
    h = new Float32Array(n * n),
    bed = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * size,
        z = (j / (n - 1) - 0.5) * size,
        wob = N.fbm(x * 0.018, z * 0.018, 4),
        cd = river ? river.dist(x, z) : 0,
        r = river ? cd / 8.2 + wob * 0.25 : Math.hypot(x * 0.72, z + 14) / lake + wob * 0.75,
        far = step(lake * 1.35, size * 0.46, Math.hypot(x * 0.85, z + 6)) * mix(1, 0.35, step(10, 70, z));
      h[j * n + i] =
        ((dry ? 1.9 + N.fbm(x * 0.035 + 9, z * 0.035) * 2.4 : mix(river ? -1.5 : -3.4, 1.3, step(river ? 0.4 : 0.62, 1.12, r))) +
          step(1, 1.8, r) * (N.fbm(x * 0.03, z * 0.03) * 2.6 + 0.6) +
          (river?.fall
            ? river.fall.y *
              step(river.fall.z, river.fall.z - 1.6, z + N.fbm(x * 0.14, 3) * 3 * step(4, 12, cd)) *
              mix(1, 0.75, step(0.9, 0.3, r))
            : 0) +
          far * (river ? step(10, 40, cd) : 1) * (N.ridge(x * 0.0085 + 3, z * 0.0085) * hills + 2)) /
        cell;
      bed[j * n + i] = dry ? step(18, 60, Math.hypot(x, z - 20)) : river ? step(12, 34, cd) : step(1.2, 2.0, r);
    }
  const before = h.slice();
  if (T.drops) erode(h, n, T.drops, seed + 1);
  for (let i = 0; i < h.length; i++) h[i] = mix(before[i], h[i], bed[i]); // the lake and its banks keep their shape: washed-down soil would fill it
  for (let i = 0; i < h.length; i++) h[i] *= cell;
  const at = (x, z) => {
    const u = clamp((x / size + 0.5) * (n - 1), 0, n - 1.001),
      v = clamp((z / size + 0.5) * (n - 1), 0, n - 1.001),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * n + i;
    return mix(mix(h[k], h[k + 1], a), mix(h[k + n], h[k + n + 1], a), b);
  };
  const g = new THREE.PlaneGeometry(size, size, n - 1, n - 1).rotateX(-Math.PI / 2),
    P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, h[i]);
  g.computeVertexNormals();
  const mat = snow
    ? real({ color: '#e9eef5', roughness: 0.75 }, { pattern: 'plaster', scale: 0.6, bump: 6, wet: false })
    : real({ color: '#ffffff', roughness: 0.92 }, { pattern: 'ground', bump: 1.3, caustics: caustics ? level : null });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  const tex = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.FloatType);
  tex.needsUpdate = true;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  // smooth sampling of float maps is optional on phones, so blend a half-float copy instead
  const half = new Uint16Array(h.length);
  for (let i = 0; i < h.length; i++) half[i] = THREE.DataUtils.toHalfFloat(h[i]);
  const soft = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
  soft.magFilter = soft.minFilter = THREE.LinearFilter;
  soft.needsUpdate = true;
  return {
    mesh,
    at,
    slope: (x, z) => Math.hypot(at(x + 0.6, z) - at(x - 0.6, z), at(x, z + 0.6) - at(x, z - 0.6)) / 1.2,
    map: { tex: soft, size },
    size,
  };
}

/** Space colonization: points fill the crown, the nearest twig reaches for each, a point vanishes once reached. Thickness follows what each branch carries. */
export function growTree(
  seed,
  { trunk = 2.6, crown = [3, 2.3, 3], lean = 0.4, points = 420, seg = 0.3, reach = 2, kill = 0.55, base = 0.2, clumps = 6 } = {},
) {
  const r = rng(seed),
    nodes = [],
    add = (p, up) => {
      nodes.push({ p, up, kids: [], a: 0 });
      if (up >= 0) nodes[up].kids.push(nodes.length - 1);
      return nodes.length - 1;
    };
  const q = r() * 6.283;
  let last = add([0, -0.3, 0], -1);
  const nT = Math.round(trunk / seg);
  for (let i = 1; i <= nT; i++) {
    const t = i / nT;
    last = add(
      [Math.cos(q) * lean * t * t + Math.sin(t * 5 + q) * 0.07, t * trunk, Math.sin(q) * lean * t * t + Math.cos(t * 4) * 0.07],
      last,
    );
  }
  const top = nodes[last].p,
    c = [top[0], top[1] + crown[1] * 0.55, top[2]],
    balls = [...Array(clumps)].map((_, i) => {
      const a = (i / clumps) * 6.283 + r() * 0.8,
        d = i ? 0.42 + r() * 0.4 : 0;
      return [
        c[0] + Math.cos(a) * crown[0] * d,
        c[1] + (i ? r() - 0.45 : 0.55) * crown[1],
        c[2] + Math.sin(a) * crown[2] * d,
        0.4 + r() * 0.2,
      ];
    });
  let pts = [];
  while (pts.length < points) {
    const b = balls[(r() * balls.length) | 0],
      y = r() * 2 - 1,
      a = r() * 6.283,
      s = Math.sqrt(1 - y * y),
      d = Math.cbrt(r()) * b[3];
    pts.push([b[0] + Math.cos(a) * s * d * crown[0], b[1] + y * d * crown[1], b[2] + Math.sin(a) * s * d * crown[2]]);
  }
  for (let it = 0; it < 70 && pts.length; it++) {
    const pull = new Map(),
      keep = [];
    for (const p of pts) {
      let best = -1,
        bd = it < 10 ? 1e9 : reach * reach;
      for (let i = Math.max(1, nT - 3); i < nodes.length; i++) {
        const o = nodes[i].p,
          d = (o[0] - p[0]) ** 2 + (o[1] - p[1]) ** 2 + (o[2] - p[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0 && bd < kill * kill) continue;
      keep.push(p);
      if (best < 0) continue;
      const o = nodes[best].p,
        l = Math.sqrt(bd),
        v = pull.get(best) || [0, 0, 0];
      for (let k = 0; k < 3; k++) v[k] += (p[k] - o[k]) / l;
      pull.set(best, v);
    }
    pts = keep;
    if (!pull.size) break;
    for (const [i, v] of pull) {
      if (nodes[i].kids.length > 3) continue;
      const o = nodes[i].p;
      v[0] += (r() - 0.5) * 0.5;
      v[1] += (r() - 0.35) * 0.4;
      v[2] += (r() - 0.5) * 0.5;
      const l = Math.hypot(...v) || 1;
      add(
        o.map((x, k) => x + (v[k] / l) * seg),
        i,
      );
    }
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    const m = nodes[i];
    if (!m.kids.length) m.a = 1;
    if (i) nodes[m.up].a += m.a;
  }
  const k = base / nodes[0].a ** 0.43;
  for (const m of nodes) m.r = Math.max(0.007, k * m.a ** 0.43);
  return { nodes, c, crown };
}

/** Skin over the branches: one tapering tube per limb, following the thickest child so forks look grown, not glued. */
export function barkOf({ nodes }, sides = 7, thinnest = 0) {
  const geos = [],
    walk = [[0, -1]];
  while (walk.length) {
    let [i, from] = walk.pop();
    const path = from < 0 ? [i] : [from, i];
    for (;;) {
      const s = nodes[i].kids.slice().sort((a, b) => nodes[b].a - nodes[a].a);
      if (!s.length) break;
      for (const o of s.slice(1)) walk.push([o, i]);
      i = s[0];
      path.push(i);
    }
    const R0 = nodes[path[1] ?? 0].r;
    if (path.length < 2 || R0 < thinnest) continue;
    const cv = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...nodes[q].p))),
      sd = R0 > 0.05 ? sides : R0 > 0.02 ? 4 : 3,
      sg = Math.max(1, R0 > 0.02 ? path.length - 1 : (path.length / 2) | 0),
      g = new THREE.TubeGeometry(cv, sg, 1, sd),
      P = g.attributes.position,
      v = new THREE.Vector3(),
      o = new THREE.Vector3();
    for (let j = 0; j <= sg; j++) {
      const t = j / sg;
      cv.getPointAt(t, o);
      const f = t * (path.length - 1),
        a = Math.floor(f),
        ra = from >= 0 && a === 0 ? nodes[path[1]].r : nodes[path[a]].r,
        rb = nodes[path[Math.min(a + 1, path.length - 1)]].r,
        R = mix(ra, rb, f - a) * (from < 0 && t < 0.12 ? 1 + (0.12 - t) * 6 : 1);
      for (let e = 0; e <= sd; e++) {
        const w = j * (sd + 1) + e;
        v.fromBufferAttribute(P, w).sub(o).multiplyScalar(R).add(o);
        P.setXYZ(w, v.x, v.y, v.z);
      }
    }
    geos.push(g);
  }
  return mergeGeometries(geos);
}

/** Folded leaves or petals on the outer twigs. Normals lean outward from the crown so the tree shades as one soft volume. Colour holds the shade inside the crown. */
export function leavesOf({ nodes, c, crown }, seed, count, { size = 0.2, petal = false, colors = ['#4f6b2a', '#7d8f3a'] } = {}) {
  const r = rng(seed),
    tips = nodes.filter((m) => m.a < 6 && m.up > 3),
    pos = [],
    nor = [],
    col = [],
    A = colors.map((x) => new THREE.Color(x)),
    C = new THREE.Color(),
    X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    Nn = new THREE.Vector3(),
    p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const m = tips[(r() * tips.length) | 0],
      s = size * (0.6 + r() * 0.8);
    p.set(m.p[0] + (r() - 0.5) * 0.55, m.p[1] + (r() - 0.5) * 0.45, m.p[2] + (r() - 0.5) * 0.55);
    Nn.set(p.x - c[0], (p.y - c[1]) * 1.2 + 0.7, p.z - c[2]).normalize();
    Y.set(r() - 0.5, r() - (petal ? 0.4 : 0.75), r() - 0.5).normalize();
    X.set(r() - 0.5, r() - 0.5, r() - 0.5)
      .cross(Y)
      .normalize();
    Z.crossVectors(X, Y);
    const inside = clamp(
        0.35 + 0.65 * Math.hypot((p.x - c[0]) / crown[0], (p.y - c[1]) / crown[1], (p.z - c[2]) / crown[2]) + (p.y - c[1]) * 0.08,
      ),
      w = petal ? 0.44 : 0.27;
    C.lerpColors(A[0], A[1], r()).multiplyScalar(inside * (0.85 + r() * 0.3));
    const pt = (x, y, z) => {
      pos.push(p.x + (X.x * x + Y.x * y + Z.x * z) * s, p.y + (X.y * x + Y.y * y + Z.y * z) * s, p.z + (X.z * x + Y.z * y + Z.z * z) * s);
      const k = 0.5;
      nor.push(
        Nn.x * (1 - k) + Z.x * k + X.x * x * 0.8,
        Nn.y * (1 - k) + Z.y * k + X.y * x * 0.8,
        Nn.z * (1 - k) + Z.z * k + X.z * x * 0.8,
      );
      const e = petal && y > 0.7 ? 1.12 : 1;
      col.push(C.r * e, C.g * e, C.b * e);
    };
    const b = [0, 0, 0],
      L = [-w, 0.36, 0.13],
      R = [w, 0.36, 0.13],
      l2 = [-w * 0.74, 0.72, 0.09],
      r2 = [w * 0.74, 0.72, 0.09],
      t = [0, 1, petal ? 0.16 : -0.08];
    for (const tri of petal
      ? [
          [b, R, L],
          [L, R, l2],
          [R, r2, l2],
          [l2, r2, t],
        ]
      : [
          [b, R, L],
          [L, R, l2],
          [R, r2, l2],
          [l2, r2, t],
        ])
      for (const q of tri) pt(...q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Put many copies down. place(i, r) returns {p, s, ry, tilt} or null to skip a spot. */
export function scatter(geo, mat, count, seed, place, { shadow = false, tint = 0.18, scene = null } = {}) {
  const r = rng(seed),
    im = new THREE.InstancedMesh(geo, mat, count),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    C = new THREE.Color();
  let k = 0;
  for (let i = 0; i < count * 6 && k < count; i++) {
    const o = place(k, r);
    if (!o) continue;
    E.set(o.tilt ? (r() - 0.5) * o.tilt : 0, o.ry ?? r() * 6.283, o.tilt ? (r() - 0.5) * o.tilt : 0);
    M.compose(
      new THREE.Vector3(...o.p),
      Q.setFromEuler(E),
      typeof o.s === 'number' ? new THREE.Vector3(o.s, o.s, o.s) : new THREE.Vector3(...o.s),
    );
    im.setMatrixAt(k, M);
    const v = 1 + (r() - 0.5) * 2 * tint;
    im.setColorAt(k, C.setRGB(v * (1 + (r() - 0.5) * tint), v, v * (1 - r() * tint * 0.6)));
    k++;
  }
  im.count = k;
  im.computeBoundingSphere();
  im.castShadow = shadow;
  im.receiveShadow = true;
  scene?.add(im);
  return im;
}

export function blade(segs = 3) {
  const pos = [],
    nor = [],
    col = [],
    at = (t) => 0.009 * (1 - t * t * 0.95);
  for (let i = 0; i < segs; i++) {
    const a = i / segs,
      b = (i + 1) / segs,
      wa = at(a),
      wb = at(b),
      z = (t) => t * t * 0.22,
      L = [-wa, a, z(a)],
      R = [wa, a, z(a)],
      l = [-wb, b, z(b)],
      q = [wb, b, z(b)];
    for (const [p, t] of [
      [L, a],
      [R, a],
      [l, b],
      [R, a],
      [q, b],
      [l, b],
    ]) {
      pos.push(...p);
      nor.push(p[0] * 30, 0.9, 0.45);
      const k = 0.25 + t * 0.85;
      col.push(k, k, k * 0.9);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** A small meadow flower, 1 high: scale it to its real height. Tinted by the material colour, with a yellow centre. */
export function flower(petals = 6) {
  const pos = [],
    nor = [],
    col = [],
    put = (c, up, ...v) => {
      for (const p of v) {
        pos.push(...p);
        nor.push(p[0] * up, 1, p[2] * up);
        col.push(...c);
      }
    },
    green = [0.12, 0.22, 0.05],
    gold = [1.1, 0.62, 0.08];
  put(green, 0, [-0.008, 0, 0], [0.008, 0, 0], [0.006, 1, 0.03]);
  put(green, 0, [-0.008, 0, 0], [0.006, 1, 0.03], [-0.006, 1, 0.03]);
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * 6.283,
      at = (r, d, y) => [Math.cos(a + d) * r, 1 + y, 0.03 + Math.sin(a + d) * r],
      c = at(0.012, 0, 0),
      l = at(0.075, -0.4, 0.03),
      q = at(0.075, 0.4, 0.03),
      t = at(0.115, 0, 0.022),
      w = [1, 1, 1];
    put(w, 2.5, c, q, l);
    put(w, 2.5, l, q, t);
  }
  for (let i = 0; i < 6; i++) {
    const p = (k) => [Math.cos(k * 1.047) * 0.026, 1.008, 0.03 + Math.sin(k * 1.047) * 0.026];
    put(gold, 8, [0, 1.024, 0.03], p(i + 1), p(i));
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v] of [
    ['position', pos],
    ['normal', nor],
    ['color', col],
  ])
    g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  return g;
}

export function rock(seed, detail = 3) {
  const g = new THREE.IcosahedronGeometry(0.5, detail * 3),
    P = g.attributes.position,
    N = noise2(seed),
    v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    const f = 1 + N.fbm(v.x * 1.3 + 5, v.y * 1.3 + v.z * 1.7, 3) * 0.55,
      q = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
    v.multiplyScalar((0.5 * f) / mix(1, q * 1.25, 0.55));
    P.setXYZ(i, v.x * 1.25, v.y * 0.72, v.z);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Fish: a wave runs down the body, stronger at the tail, while each one follows its own slow closed path. */
export function makeFish(count, seed, { center = [0, 0], spread = 5, depth = [-0.7, -0.35], size = 0.72 } = {}) {
  const prof = [
      [0, 0.01],
      [0.06, 0.07],
      [0.2, 0.115],
      [0.42, 0.12],
      [0.65, 0.075],
      [0.84, 0.03],
      [0.9, 0.022],
    ],
    pos = [],
    nor = [],
    col = [],
    sd = 10,
    ring = prof.map(([z, r]) =>
      [...Array(sd + 1)].map((_, i) => {
        const a = (i / sd) * 6.283;
        return [Math.cos(a) * r * 0.72, Math.sin(a) * r, 0.5 - z];
      }),
    ),
    tri = (...q) => {
      const [a, b, c] = q.map((x) => new THREE.Vector3(...x)),
        n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      for (const x of q) {
        pos.push(...x);
        nor.push(x[0] * 8 + n.x * 0.2, x[1] * 6 + n.y * 0.2, n.z * 0.2);
        const k = x[1] < -0.03 ? 1.25 : 1;
        col.push(k, k, k);
      }
    };
  for (let i = 0; i < ring.length - 1; i++)
    for (let j = 0; j < sd; j++) {
      tri(ring[i][j], ring[i + 1][j], ring[i][j + 1]);
      tri(ring[i + 1][j], ring[i + 1][j + 1], ring[i][j + 1]);
    }
  for (const [y, z] of [
    [0.15, -0.66],
    [-0.15, -0.66],
  ])
    tri([0, 0, -0.38], [0, y, z], [0, y * 0.25, -0.55]);
  tri([0, 0.1, 0.2], [0, 0.2, 0.02], [0, 0.1, -0.12]);
  for (const s of [-1, 1]) tri([s * 0.06, -0.04, 0.24], [s * 0.21, -0.08, 0.12], [s * 0.06, -0.05, 0.12]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.4, side: THREE.DoubleSide }),
    r = rng(seed);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    // spine modeling: bend along a centre curve and turn every slice with its slope, stronger toward the tail
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uTime;
vec2 spine(float z, float id){ float s = clamp((.5 - z) / 1.16, 0., 1.), ph = uTime * (3.6 + fract(id * .37) * 1.4) - s * 5.2 + id * 1.7, am = .012 + .115 * s * s; return vec2(am * sin(ph), -(.23 * s * sin(ph) - 5.2 * am * cos(ph)) / 1.16); } // offset, slope`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n vec2 sp = spine(position.z, float(gl_InstanceID)); float sq = inversesqrt(1. + sp.y * sp.y); objectNormal = vec3((objectNormal.x + objectNormal.z * sp.y) * sq, objectNormal.y, (objectNormal.z - objectNormal.x * sp.y) * sq);',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed = vec3(sp.x + position.x * sq, position.y, position.z - position.x * sp.y * sq);',
      );
  };
  const im = new THREE.InstancedMesh(g, m, count),
    S = [...Array(count)].map(() => ({
      a: r() * 6.283,
      rx: spread * (0.35 + r() * 0.65),
      rz: spread * (0.3 + r() * 0.5),
      w: (r() < 0.5 ? -1 : 1) * (0.05 + r() * 0.05),
      y: mix(depth[0], depth[1], r()),
      s: size * (0.7 + r() * 0.6),
      x: (r() - 0.5) * spread,
      z: (r() - 0.5) * spread * 0.6,
    })),
    pal = ['#e2571e', '#f3ead9', '#e8a33a', '#d6401c', '#f6efe6', '#2b2826'],
    O = new THREE.Object3D();
  S.forEach((_, i) => im.setColorAt(i, new THREE.Color(pal[i % pal.length])));
  im.frustumCulled = false;
  const path = (s, t) => {
    const q = s.a + t * s.w;
    return [
      center[0] + s.x + Math.cos(q) * s.rx + Math.sin(q * 2 + s.a) * 0.5,
      s.y + Math.sin(q * 3) * 0.05,
      center[1] + s.z + Math.sin(q) * s.rz,
    ];
  };
  im.userData.at = (i, t) => path(S[i % count], t);
  im.userData.update = (t) => {
    S.forEach((s, i) => {
      const p = path(s, t),
        n = path(s, t + 0.12);
      O.position.set(...p);
      O.lookAt(...n);
      O.scale.setScalar(s.s);
      O.updateMatrix();
      im.setMatrixAt(i, O.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}

/** Petals, dust, snow or rain in a box around the camera, wrapped so it never runs out. */
export function makeDrift(kind, count, seed, box = [16, 9, 16]) {
  const K = {
    petals: { geo: new THREE.CircleGeometry(0.034, 12).scale(0.8, 1.2, 1), c: '#f6d3d8', v: [0.5, -0.45, 0.2], spin: 1, op: 1 },
    dust: { geo: new THREE.CircleGeometry(0.0022, 10), c: '#fff0d4', v: [0.05, 0.02, 0.03], spin: 0, op: 0.35 },
    snow: { geo: new THREE.CircleGeometry(0.016, 10), c: '#ffffff', v: [0.3, -0.9, 0.1], spin: 0, op: 0.9 },
    rain: { geo: new THREE.PlaneGeometry(0.0035, 0.42), c: '#cfdcea', v: [0.5, -11, 0], spin: 0, op: 0.22 },
  }[kind];
  if (kind === 'petals') {
    const P = K.geo.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, (P.getX(i) ** 2 + P.getY(i) ** 2) * 14);
    K.geo.computeVertexNormals();
  }
  const r = rng(seed),
    g = new THREE.InstancedBufferGeometry();
  g.index = K.geo.index;
  g.setAttribute('position', K.geo.attributes.position);
  g.setAttribute('normal', K.geo.attributes.normal);
  const o = new Float32Array(count * 4);
  for (let i = 0; i < o.length; i++) o[i] = r();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(o, 4));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: K.op < 1,
    depthWrite: K.op === 1,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: U.uTime,
      uC: { value: new THREE.Color(K.c) },
      uV: { value: new THREE.Vector3(...K.v) },
      uB: { value: new THREE.Vector3(...box) },
      uL: { value: 1 },
    },
    vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uV, uB; varying float vA, vN; void main(){ vec3 p = seed.xyz * uB + uV * (.7 + .6 * seed.w) * uTime; ${kind === 'rain' ? '' : 'p.xz += vec2(sin(uTime * .7 + seed.w * 40.), cos(uTime * .6 + seed.x * 40.)) * .35;'} p = mod(p - cameraPosition, uB) - uB * .5 + cameraPosition; vec3 q = position; ${K.spin ? 'float a = uTime * (1. + seed.w) + seed.x * 40., b = uTime * 1.3 + seed.y * 40.; mat2 A = mat2(cos(a), -sin(a), sin(a), cos(a)), B = mat2(cos(b), -sin(b), sin(b), cos(b)); q.xy = A * q.xy; q.yz = B * q.yz; vN = abs((B * vec2(0., 1.)).y); vec4 v = viewMatrix * vec4(p + q * (.7 + seed.w * .6), 1.);' : kind === 'rain' ? 'vN = 1.; vec3 side = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec4 v = viewMatrix * vec4(p + side * q.x + vec3(.045, 1., 0.) * q.y, 1.);' : 'vN = 1.; vec4 v = viewMatrix * vec4(p, 1.); v.xy += q.xy * (.5 + seed.w);'} float d = -v.z; vA = ${kind === 'rain' ? 'smoothstep(1.5, 5., d)' : 'smoothstep(.4, 1.2, d)'} * smoothstep(uB.z * .5, uB.z * .3, d); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uC; uniform float uL; varying float vA, vN; void main(){ ${K.op === 1 ? 'if (vA < .5) discard;' : ''} gl_FragColor = vec4(uC * uL * (.45 + .55 * vN), ${K.op === 1 ? '1.' : `vA * ${K.op}`});\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

/** A winding river: centre line, distance to it, and where it falls. The view looks up the river from its near bank. */
export function makeRiver(withFall) {
  const c = new THREE.CatmullRomCurve3(
      [
        [-14, -170],
        [5, -105],
        [-7, -62],
        [0, -30],
        [0.5, -16],
        [4, -4],
        [18, 7],
        [44, 11],
        [80, 6],
        [170, 12],
      ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    ).getPoints(260),
    dist = (x, z) => {
      let m = 1e9;
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1],
          b = c[i],
          ux = b.x - a.x,
          uz = b.z - a.z,
          k = clamp(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz), 0, 1);
        m = Math.min(m, Math.hypot(x - a.x - ux * k, z - a.z - uz * k));
      }
      return m;
    };
  return { dist, fall: withFall ? { x: 0.4, y: 6.2, z: -24, half: 3, reach: 2.2 } : null };
}
