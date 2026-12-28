// Shape grammar: a building is one box, rewritten by rules until only parts are left. Parts that repeat are instanced.
//   Building -> Plinth Storey(n)    Storey -> Posts Bays Beam Eave Storey(n-1, smaller) | Roof    Bay -> Door | Window | Wall
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './nature.js';

const strip = (g) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  return g;
};
export const box = (w, h, d, x = 0, y = 0, z = 0, bevel = 0.012) =>
  strip(new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, w / 3, h / 3, d / 3)).translate(x, y, z)); // a real edge is never razor sharp: the bevel catches a thin highlight

const slim = (w, h, d, x = 0, y = 0, z = 0) => strip(new THREE.BoxGeometry(w, h, d).translate(x, y, z)); // for parts too small to show a bevel
// too small for their shadow to be seen
const NO_SHADOW = new Set(['tileEnd', 'carving', 'apron', 'stud', 'band', 'bell', 'leaf', 'scroll', 'plaque', 'cross']);
// what a puddle still shows on a weak device
const MIRRORED = new Set(['post', 'window', 'door', 'paper', 'lamp', 'garden']);

export class Grammar {
  /** light: fewer and simpler small parts, for phones and weak laptops */
  constructor(seed, light = false) {
    this.light = light;
    this.r = rng(seed);
    this.solid = {};
    this.many = {};
    this.lamps = [];
  }
  add(mat, geo) {
    (this.solid[mat] ||= []).push(strip(geo));
  }
  put(part, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) {
    (this.many[part] ||= []).push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
        new THREE.Vector3(sx, sy, sz),
      ),
    );
  }
  building({ w = 9, d = 6, storeys = 2, h = 2.9, bays = 5, side = 3, shrink = 0.78, style = 'pagoda' } = {}) {
    this.add('stone', box(w + 2.6, 0.5, d + 2.6, 0, 0.25, 0, 0.04));
    this.add('stone', box(w + 3, 0.12, d + 3, 0, 0.5, 0, 0.03));
    for (let i = 0; i < 3; i++) this.add('stone', box(2.8, 0.17, 0.4, 0, 0.42 - i * 0.17, d / 2 + 1.65 + i * 0.36, 0.02));
    this.storey(w, d, h, 0.56, storeys, bays, side, shrink, style, true);
    return this;
  }
  storey(w, d, h, y, left, bays, side, shrink, style, first) {
    const fw = w / bays,
      sw = d / side;
    for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) this.put('post', (i / bays - 0.5) * w, y, (s * d) / 2, 0, 1, h, 1);
    for (let i = 1; i < side; i++) for (const s of [-1, 1]) this.put('post', (s * w) / 2, y, (i / side - 0.5) * d, 0, 1, h, 1);
    for (let i = 0; i < bays; i++) {
      const x = ((i + 0.5) / bays - 0.5) * w;
      this.bay(first && i === (bays - 1) / 2 ? 'door' : 'window', x, y, d / 2, 0, fw, h);
      this.bay('window', x, y, -d / 2, Math.PI, fw, h);
    }
    for (let i = 0; i < side; i++)
      for (const s of [-1, 1]) this.bay('window', (s * w) / 2, y, ((i + 0.5) / side - 0.5) * d, (s * Math.PI) / 2, sw, h);
    for (const s of [-1, 1]) {
      this.add('wood', box(w + 0.5, 0.26, 0.2, 0, y + h, (s * d) / 2));
      this.add('wood', box(0.2, 0.26, d + 0.5, (s * w) / 2, y + h, 0));
      this.add('trim', slim(w + 0.42, 0.04, 0.24, 0, y + h - 0.15, (s * d) / 2));
    }
    this.dress(w, d, h, y, bays, side, first);
    const n = bays * 2,
      over = 1.25;
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) this.put('bracket', (i / n - 0.5) * w, y + h + 0.12, (s * d) / 2, s > 0 ? 0 : Math.PI);
    this.roof(w + over * 2, d + over * 2, y + h + 0.34, left > 1 ? 1.5 : 2.3, left > 1 ? shrink * 0.62 : 1);
    if (first)
      for (const i of [...Array(bays + 1).keys()]) {
        const x = (i / bays - 0.5) * w;
        if (Math.abs(x) > 0.6) this.lantern(x, y + h - 0.62, d / 2 + 0.75);
      }
    if (left > 1) this.add('wood', box(w * shrink + 0.24, 1.3, d * shrink + 0.24, 0, y + h + 0.52, 0)); // closes the gap between a roof and the floor above it
    if (first) this.gable(4.6, y + h + 0.3, d / 2 + over + 0.55, d / 2 - 0.1);
    if (left > 1) this.balcony(w * shrink, d * shrink, y + h + 1.04);
    if (left > 1)
      this.storey(
        w * shrink,
        d * shrink,
        h * 0.84,
        y + h + 1.12,
        left - 1,
        Math.max(3, bays - 2),
        Math.max(1, side - 1),
        shrink,
        style,
        false,
      );
  }
  bay(kind, x, y, z, ry, w, h) {
    this.put('paper', x, y, z, ry, w - 0.2, h - 0.2, 1);
    this.put(kind, x, y, z, ry, w - 0.2, h - 0.2, 1);
  }
  /** Curved hip roof with raised tile rows. open below 1 leaves room for the next storey. */
  roof(W, D, y0, H, open) {
    const ridge = Math.max(W - D, W * 0.24) / 2,
      tile = 0.26,
      f = (s, long, u, t, up) => {
        const a = u * 2 - 1,
          T = t * open,
          half = long ? W / 2 + (ridge - W / 2) * T : (D / 2) * (1 - T),
          out = long ? (D / 2) * (1 - T) : W / 2 + (ridge - W / 2) * T,
          q = a * half,
          y = y0 + H * T ** 1.4 + 0.5 * Math.abs(a) ** 4 * (1 - T) ** 3 + up * Math.abs(Math.cos((q / tile) * Math.PI)) * 0.06;
        return long ? [q * s, y, out * s] : [out * s, y, -q * s];
      };
    const sheet = (nu, nv, fn) => {
      const g = new THREE.PlaneGeometry(1, 1, nu, nv),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) P.setXYZ(i, ...fn(P.getX(i) + 0.5, P.getY(i) + 0.5));
      g.computeVertexNormals();
      return g;
    };
    for (const s of [-1, 1])
      for (const long of [true, false]) {
        const rows = Math.round((long ? W : D) / tile);
        this.add(
          'tile',
          sheet(rows * 5, 10, (u, t) => f(s, long, u, t, 1)),
        );
        this.add(
          'wood',
          sheet(10, 3, (u, t) => {
            const p = f(s, long, 1 - u, t * 0.8, 0);
            p[1] -= 0.14;
            return p;
          }),
        );
        this.add(
          'trim',
          sheet(20, 1, (u, t) => {
            const p = f(s, long, u, 0, 0);
            p[1] -= 0.15 * (1 - t) - 0.02;
            return p;
          }),
        );
        const hip = [];
        for (let t = 0; t <= 1.001; t += 0.125) {
          const p = f(s, long, 1, t, 0);
          hip.push(new THREE.Vector3(p[0], p[1] + 0.06, p[2]));
        }
        this.add('tile', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hip), 16, 0.085, 6));
        // round tile ends, rafters with metal tips, and the figures that sit on the corner ridges
        const len = long ? W : D,
          ry = long ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2,
          k = Math.floor(len / 2 / tile);
        for (let i = -k; i <= k; i++) {
          const p = f(s, long, (i * tile) / len + 0.5, 0, 1);
          this.put('tileEnd', p[0], p[1] + 0.01, p[2], ry);
        }
        for (let i = -k * 1.5 + 3; i <= k * 1.5 - 3; i++) {
          const p = f(s, long, (i * tile) / 1.5 / len + 0.5, 0, 0);
          this.put('rafter', p[0], p[1] - 0.2, p[2], ry);
        }
        if (long) {
          const c0 = f(s, true, 1, 0, 0),
            out = Math.atan2(c0[0], c0[2]);
          this.put('horn', c0[0], c0[1] + 0.05, c0[2], out);
          this.put('bell', c0[0] * 0.985, c0[1] - 0.2, c0[2] * 0.985, out);
          for (let i = 1; i < 5; i++) {
            const p = f(s, true, 1, 0.07 + i * 0.075, 0);
            this.put('beast', p[0], p[1] + 0.13, p[2], out, 1.1 - i * 0.06, 1.1 - i * 0.06, 1.1 - i * 0.06);
          }
        }
      }
    if (open === 1) {
      const y = y0 + H;
      this.add('tile', box(ridge * 2 + 0.5, 0.34, 0.26, 0, y + 0.1, 0, 0.03));
      this.add('trim', box(ridge * 2 + 0.56, 0.035, 0.31, 0, y + 0.17, 0, 0.01));
      for (let x = -ridge; x <= ridge; x += 0.36) for (const s of [-1, 1]) this.put('tileEnd', x, y + 0.05, s * 0.12, s > 0 ? 0 : Math.PI, 0.8, 0.8, 0.8);
      for (const s of [-1, 1]) this.put('fish', s * (ridge + 0.12), y + 0.3, 0, s > 0 ? 0 : Math.PI);
    }
    if (open === 1)
      this.add(
        'tile',
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            [
              [-ridge - 0.25, 0.36],
              [-ridge * 0.6, 0.1],
              [ridge * 0.6, 0.1],
              [ridge + 0.25, 0.36],
            ].map(([x, y]) => new THREE.Vector3(x, y0 + H + y, 0)),
          ),
          24,
          0.13,
          8,
        ),
      );
  }
  /** Carved panels over the bays, metal bands on the posts, flower studs on the beams. */
  dress(w, d, h, y, bays, side, first) {
    const face = (x, z, ry, fw) => {
      this.put('carving', x, y + h - 0.63, z, ry, fw - 0.24, 1, 1);
      this.put('apron', x, y + 0.06, z, ry, fw - 0.3, 1, 1);
    };
    for (let i = 0; i < bays; i++)
      for (const s of [-1, 1]) {
        const x = ((i + 0.5) / bays - 0.5) * w;
        if (first && s > 0 && i === (bays - 1) / 2) {
          this.put('carving', x, y + h - 0.63, (s * d) / 2, 0, w / bays - 0.24, 1, 1);
          this.put('apron', x, y + 0.14, (s * d) / 2 + 0.02, 0, w / bays - 0.3, 1.15, 1);
        }
        else face(x, (s * d) / 2, s > 0 ? 0 : Math.PI, w / bays);
      }
    for (let i = 0; i < side; i++) for (const s of [-1, 1]) face((s * w) / 2, ((i + 0.5) / side - 0.5) * d, (s * Math.PI) / 2, d / side);
    for (let i = 0; i <= bays; i++)
      for (const s of [-1, 1]) {
        const x = (i / bays - 0.5) * w;
        for (const q of [0.16, 0.62, h - 0.72]) this.put('band', x, y + q, (s * d) / 2);
        this.put('stud', x, y + h, (s * d) / 2 + s * 0.1, s > 0 ? 0 : Math.PI);
      }
    for (const s of [-1, 1]) for (const e of [-1, 1]) this.put('nose', (e * (w + 0.5)) / 2, y + h, (s * d) / 2, e > 0 ? 0 : Math.PI);
  }
  /** A railed gallery round an upper floor. */
  balcony(w, d, y) {
    const W = w + 1.3,
      D = d + 1.3;
    this.add('wood', box(W, 0.1, D, 0, y, 0, 0.02));
    this.add('trim', slim(W + 0.03, 0.03, D + 0.03, 0, y + 0.01, 0));
    for (const [n, len, long] of [
      [Math.round(W / 1.1), W - 0.12, true],
      [Math.round(D / 1.1), D - 0.12, false],
    ])
      for (const s of [-1, 1]) {
        const o = ((long ? D : W) / 2 - 0.06) * s;
        for (const [q, t] of [
          [0.2, 0.035],
          [0.4, 0.035],
          [0.58, 0.06],
        ])
          this.add('wood', long ? box(len + (q > 0.5 ? 0.4 : 0), t, t, 0, y + q, o) : box(t, t, len + (q > 0.5 ? 0.4 : 0), o, y + q, 0));
        for (let i = 0; i <= n; i++) {
          const a = (i / n - 0.5) * len;
          this.put('rail', long ? a : o, y + 0.05, long ? o : a);
          if (i < n) this.put('cross', long ? a + len / n / 2 : o, y + 0.3, long ? o : a + len / n / 2, long ? 0 : Math.PI / 2, len / n - 0.08, 1, 1);
        }
        for (let i = 0; i <= n * 2; i++) {
          const a = (i / n / 2 - 0.5) * (len - 0.2);
          this.put('bracket', long ? a : o - s * 0.35, y - 0.2, long ? o - s * 0.35 : a, long ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2);
        }
      }
  }
  /** The curved gable over the entrance: tiles on top, a thick carved board in front, a hanging metal leaf. */
  gable(W, y0, z1, z0) {
    const rise = 0.82,
      top = (x) => y0 + rise * Math.exp(-((x / (W * 0.21)) ** 2)) + 0.2 * Math.abs((2 * x) / W) ** 3,
      sheet = (nu, nv, fn) => {
        const g = new THREE.PlaneGeometry(1, 1, nu, nv),
          P = g.attributes.position;
        for (let i = 0; i < P.count; i++) P.setXYZ(i, ...fn(P.getX(i) + 0.5, P.getY(i) + 0.5));
        g.computeVertexNormals();
        return g;
      },
      tile = 0.23,
      board = (mat, z, a, b) =>
        this.add(
          mat,
          sheet(60, 1, (u, t) => {
            const x = (u - 0.5) * W;
            return [x, top(x) - (t ? a : b), z];
          }),
        );
    this.add(
      'tile',
      sheet(160, 6, (u, t) => {
        const x = (u - 0.5) * (W + 0.1);
        return [x, top(x) + 0.05 + Math.abs(Math.cos((x / tile) * Math.PI)) * 0.055, z1 + 0.06 + (z0 - z1) * t];
      }),
    );
    this.add(
      'wood',
      sheet(60, 2, (u, t) => {
        const x = (0.5 - u) * W;
        return [x, top(x) - 0.02, z1 + (z0 - z1) * t];
      }),
    );
    board('wood', z1 - 0.02, 0, 0.26);
    board('trim', z1, 0.0, 0.05);
    board('trim', z1, 0.2, 0.235);
    // the carved field under the curve
    this.add(
      'paint',
      sheet(60, 1, (u, t) => {
        const x = (u - 0.5) * W * 0.9;
        return [x, t ? top(x) - 0.24 : y0 - 0.16, z1 - 0.2];
      }),
    );
    this.add('wood', box(W * 0.94, 0.16, 0.16, 0, y0 - 0.2, z1 - 0.16, 0.02));
    this.add('trim', slim(W * 0.95, 0.03, 0.19, 0, y0 - 0.13, z1 - 0.16));
    for (let i = -Math.floor(W / 2 / tile); i <= W / 2 / tile; i++) this.put('tileEnd', i * tile, top(i * tile) + 0.06, z1 + 0.08, 0, 0.85, 0.85, 0.85);
    this.put('leaf', 0, y0 + rise - 0.3, z1 + 0.02);
    for (const s of [-1, 1]) {
      this.put('scroll', s * 0.52, y0 + 0.1, z1 - 0.17, 0, s, 1, 1);
      this.put('stud', s * W * 0.4, top(W * 0.4) - 0.13, z1);
      this.put('post', s * W * 0.45, 0.56, z1 - 0.16, 0, 1, y0 - 0.84, 1);
      this.put('band', s * W * 0.45, 0.8, z1 - 0.16);
      this.put('band', s * W * 0.45, y0 - 0.55, z1 - 0.16);
    }
    this.put('plaque', 0, y0 - 0.5, z1 - 0.1);
  }
  lantern(x, y, z, s = 1) {
    this.put('lamp', x, y, z, 0, s, s, s);
    this.put('cap', x, y, z, 0, s, s, s);
    this.lamps.push(new THREE.Vector3(x, y, z));
  }
  build(scene, mats) {
    const add = (o) => {
      o.castShadow = o.receiveShadow = true;
      scene.add(o);
      return o;
    };
    for (const k in this.solid) add(new THREE.Mesh(mergeGeometries(this.solid[k]), mats[k]));
    const P = parts(this.light);
    for (const k in this.many)
      for (const [mat, g] of P[k]) {
        const im = add(new THREE.InstancedMesh(g, mats[mat] || mats.wood, this.many[k].length));
        this.many[k].forEach((m, i) => im.setMatrixAt(i, m));
        im.computeBoundingSphere();
        if (mat === 'lamp' || mat === 'paperBox' || NO_SHADOW.has(k) || (this.light && k === 'rafter')) im.castShadow = false;
        if (this.light && !MIRRORED.has(k)) im.layers.set(1); // the main camera sees layer 1, the puddle mirror does not
      }
    return this;
  }
}
function parts(light) {
  const m = (...g) => mergeGeometries(g.map(strip)),
    bars = (door) => {
      const o = [box(1, 0.03, 0.09, 0, 0.015, 0), box(1, 0.03, 0.09, 0, 0.985, 0), box(1, 0.03, 0.08, 0, door ? 0.34 : 0.28, 0)];
      for (const x of door ? [-0.485, 0, 0.485] : [-0.485, 0.485]) o.push(box(0.035, 1, 0.09, x, 0.5, 0));
      const y0 = door ? 0.34 : 0.28;
      for (let i = 1; i < 8; i++) o.push(slim(0.012, 1 - y0, 0.045, i / 8 - 0.5, (1 + y0) / 2, 0.01));
      for (let i = 1; i < 5; i++) o.push(slim(1, 0.01, 0.045, 0, y0 + (i / 5) * (1 - y0), 0.01));
      if (door) for (const x of [-0.25, 0.25]) o.push(box(0.38, 0.24, 0.05, x, 0.17, 0));
      else o.push(box(0.95, 0.25, 0.05, 0, 0.14, 0));
      return m(...o);
    };
  const lathe = (p, n = 24) =>
    strip(
      new THREE.LatheGeometry(
        p.map((q) => new THREE.Vector2(...q)),
        n,
      ),
    );
  const flat = (g) => {
      g = g.toNonIndexed();
      g.computeVertexNormals();
      return g;
    },
    ring = (r, t, x = 0, y = 0, z = 0, arc = Math.PI * 2, n = 14) => new THREE.TorusGeometry(r, t, light ? 3 : 4, light ? Math.ceil(n * 0.6) : n, arc).translate(x, y, z),
    curl = (pts, t, n = 26) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, t, 5),
    spiral = (x, y, r, turns, dir, t = 0.013) =>
      curl(
        Array.from({ length: 22 }, (_, i) => {
          const a = (i / 21) * turns * Math.PI * 2,
            q = r * (1 - (i / 21) * 0.85);
          return [x + Math.cos(a) * q * dir, y + Math.sin(a) * q, 0.05];
        }),
        t,
      ),
    ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, light || r < 0.06 ? 1 : 2).scale(sx, sy, sz).translate(x, y, z);
  // overlapping wave scales, three rows deep, for the carved panel (drawn 2 wide, then scaled to the bay)
  const waves = [];
  for (let row = 0; row < 3; row++)
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.19 + (row % 2) * 0.095;
      if (Math.abs(x) < 0.93) for (const r of light ? [0.09, 0.045] : [0.09, 0.055, 0.022]) waves.push(ring(r, 0.0075, x, 0.05 + row * 0.095, 0.045 - row * 0.004, Math.PI, 8));
    }
  const half = (g) => strip(g).scale(0.5, 1, 1);
  const fishBody = [];
  for (let i = 0; i < 11; i++) {
    const q = i / 10;
    fishBody.push(ball(0.2 * (1 - q * 0.72), 0.06 - Math.sin(q * 2.2) * 0.3 + q * q * 0.55, q * 0.95, 0, 1, 1, 0.72));
  }
  for (const a of [-0.5, 0, 0.5])
    fishBody.push(new THREE.ConeGeometry(0.1, 0.5, 5).scale(1, 1, 0.3).translate(0, 0.25, 0).rotateZ(-0.25 + a).translate(0.33, 0.9, 0));
  for (const a of [0.2, 0.4, 0.6]) fishBody.push(new THREE.ConeGeometry(0.06, 0.26, 4).scale(1, 1, 0.3).rotateZ(1.5 - a).translate(-0.33 + a * 0.12, a, 0));
  return {
    tileEnd: [
      ['tile', m(new THREE.CylinderGeometry(0.068, 0.068, 0.07, light ? 8 : 12, 1, false).rotateX(Math.PI / 2))],
      ['trim', light ? m(ring(0.05, 0.008, 0, 0, 0.037)) : m(ring(0.05, 0.007, 0, 0, 0.037, Math.PI * 2, 12), new THREE.CylinderGeometry(0.02, 0.02, 0.01, 6).rotateX(Math.PI / 2).translate(0, 0, 0.038))],
    ],
    rafter: [
      ['wood', m(slim(0.075, 0.09, 1.1, 0, 0, -0.62))],
      ['trim', m(slim(0.08, 0.095, 0.03, 0, 0, -0.065))],
    ],
    horn: [
      ['tile', m(curl([[0, -0.02, -0.3], [0, 0.03, 0], [0, 0.17, 0.2], [0, 0.4, 0.28]], 0.06), ball(0.12, 0, 0.06, 0.02))],
      ['trim', m(ball(0.05, 0, 0.42, 0.28), ring(0.075, 0.014, 0, 0.05, 0.13))],
    ],
    bell: [
      [
        'trim',
        m(
          lathe([[0.0, -0.1], [0.03, -0.11], [0.055, -0.16], [0.065, -0.27], [0.09, -0.33], [0.082, -0.335], [0.05, -0.27]], 16),
          new THREE.CylinderGeometry(0.006, 0.006, 0.14, 5).translate(0, -0.04, 0),
          new THREE.CylinderGeometry(0.005, 0.005, 0.2, 5).translate(0, -0.38, 0),
          slim(0.07, 0.12, 0.008, 0, -0.52, 0),
        ),
      ],
    ],
    beast: [['tile', m(ball(0.075, 0, 0, 0, 0.8, 1, 1.25), ball(0.052, 0, 0.1, 0.06), new THREE.ConeGeometry(0.03, 0.12, 5).rotateX(-0.6).translate(0, 0.11, -0.08))]],
    fish: [['trim', m(...fishBody, ball(0.17, 0.03, 0, 0, 1.25, 0.8, 0.9))]],
    carving: [
      ['paint', half(m(slim(2, 0.42, 0.05, 0, 0.21, 0.02)))],
      ['trim', half(m(...waves, slim(2, 0.022, 0.09, 0, 0.012, 0.03), slim(2, 0.022, 0.09, 0, 0.405, 0.03), slim(0.022, 0.4, 0.09, -0.985, 0.21, 0.03), slim(0.022, 0.4, 0.09, 0.985, 0.21, 0.03)))],
    ],
    apron: [
      ['paint', half(m(slim(1.8, 0.4, 0.03, 0, 0.34, 0.045)))],
      [
        'trim',
        half(
          m(
            ...[-0.6, 0, 0.6].flatMap((x) => [ring(0.12, 0.009, x, 0.34, 0.062), ring(0.05, 0.008, x, 0.34, 0.062), ...[0, 1, 2, 3, 4, 5].map((i) => ring(0.034, 0.006, x + Math.cos((i * Math.PI) / 3) * 0.083, 0.34 + Math.sin((i * Math.PI) / 3) * 0.083, 0.062, Math.PI * 2, 8))]),
            ...[0.16, 0.52].map((y) => slim(1.76, 0.014, 0.02, 0, y, 0.062)),
            ...[-0.3, 0.3].map((x) => slim(0.014, 0.36, 0.02, x, 0.34, 0.062)),
          ),
        ),
      ],
    ],
    band: [['trim', m(new THREE.CylinderGeometry(0.139, 0.139, 0.07, 18), new THREE.CylinderGeometry(0.148, 0.148, 0.014, 18).translate(0, 0.04, 0), new THREE.CylinderGeometry(0.148, 0.148, 0.014, 18).translate(0, -0.04, 0))]],
    stud: [['trim', m(...[0, 1, 2, 3, 4, 5].map((i) => ball(0.036, Math.cos((i * Math.PI) / 3) * 0.052, Math.sin((i * Math.PI) / 3) * 0.052, 0.01, 1, 1, 0.5)), ball(0.036, 0, 0, 0.022, 1, 1, 0.8))]],
    nose: [
      ['wood', m(box(0.3, 0.2, 0.17, 0.12, 0.02, 0, 0.03), ball(0.11, 0.3, 0.05, 0, 1, 1, 0.8))],
      ['trim', m(box(0.05, 0.28, 0.215, -0.02, 0, 0, 0.01), ring(0.075, 0.012, 0.3, 0.05, 0.085), ring(0.035, 0.01, 0.3, 0.05, 0.09))],
    ],
    rail: [
      ['wood', m(box(0.075, 0.62, 0.075, 0, 0.31, 0, 0.01))],
      ['trim', m(lathe([[0.05, 0.6], [0.05, 0.66], [0.032, 0.68], [0.055, 0.73], [0.05, 0.78], [0.015, 0.84], [0, 0.87]], 14), slim(0.085, 0.03, 0.085, 0, 0.1, 0))],
    ],
    cross: [
      ['wood', m(...[-1, 1].map((s) => slim(0.98, 0.018, 0.018, 0, 0, 0).rotateZ(0.17 * s)))],
      ['trim', m(ball(0.026, 0, 0, 0.01))],
    ],
    leaf: [['trim', m(ball(0.17, 0, -0.16, 0, 1, 1.15, 0.16), ball(0.11, -0.15, -0.06, 0, 1, 1, 0.16), ball(0.11, 0.15, -0.06, 0, 1, 1, 0.16), ring(0.07, 0.015, 0, -0.13, 0.03), ball(0.035, 0, -0.38, 0, 1, 1.6, 0.4))]],
    scroll: [
      [
        'trim',
        m(
          spiral(0.05, 0.1, 0.19, 1.6, 1, 0.018),
          spiral(0.42, -0.02, 0.13, 1.5, -1, 0.016),
          spiral(0.72, -0.08, 0.09, 1.4, 1, 0.013),
          curl([[0.2, 0.05, 0.05], [0.4, 0.13, 0.05], [0.62, 0.02, 0.05], [0.95, -0.12, 0.05]], 0.014),
        ),
      ],
    ],
    plaque: [
      ['paint', m(box(1.0, 0.4, 0.06, 0, 0, 0, 0.01).rotateX(0.14))],
      ['trim', m(...[box(1.1, 0.045, 0.1, 0, 0.21, 0, 0.01), box(1.1, 0.045, 0.1, 0, -0.21, 0, 0.01), box(0.045, 0.45, 0.1, 0.53, 0, 0, 0.01), box(0.045, 0.45, 0.1, -0.53, 0, 0, 0.01)].map((g) => g.rotateX(0.14)), ...[-0.3, 0, 0.3].flatMap((x) => [ring(0.1, 0.014, x, 0, 0.045), ball(0.03, x, 0, 0.045, 1, 1, 0.5)]))],
    ],
    // a six-sided stone garden lantern, 2 high
    garden: [
      [
        'stone',
        m(
          ...[
            new THREE.CylinderGeometry(0.36, 0.42, 0.16, 6).translate(0, 0.08, 0),
            new THREE.CylinderGeometry(0.2, 0.32, 0.12, 6).translate(0, 0.22, 0),
            new THREE.CylinderGeometry(0.34, 0.18, 0.16, 6).translate(0, 1.0, 0),
            new THREE.CylinderGeometry(0.38, 0.38, 0.07, 6).translate(0, 1.11, 0),
            new THREE.CylinderGeometry(0.3, 0.3, 0.05, 6).translate(0, 1.55, 0),
            new THREE.CylinderGeometry(0.3, 0.56, 0.13, 6).translate(0, 1.64, 0),
            new THREE.CylinderGeometry(0.08, 0.3, 0.17, 6).translate(0, 1.79, 0),
          ].map(flat),
          new THREE.CylinderGeometry(0.14, 0.16, 0.7, 16).translate(0, 0.6, 0),
          ring(0.15, 0.03).rotateX(Math.PI / 2).translate(0, 0.6, 0),
          lathe([[0.1, 1.86], [0.12, 1.9], [0.06, 1.93], [0.11, 1.99], [0.1, 2.06], [0.03, 2.13], [0, 2.18]], 16),
          ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
            const a = (i * Math.PI) / 3;
            return [
              box(0.055, 0.4, 0.055, Math.sin(a) * 0.255, 1.34, Math.cos(a) * 0.255, 0.008),
            ];
          }),
        ),
      ],
      ['wood', m(...[0, 1, 2, 3, 4, 5].flatMap((i) => [slim(0.012, 0.38, 0.012, 0, 1.34, 0.222), slim(0.24, 0.012, 0.012, 0, 1.4, 0.222), slim(0.24, 0.012, 0.012, 0, 1.28, 0.222)].map((g) => g.rotateY(((i + 0.5) * Math.PI) / 3))))],
      ['paperBox', m(flat(new THREE.CylinderGeometry(0.235, 0.235, 0.38, 6)).translate(0, 1.34, 0))],
    ],
    post: [
      ['wood', m(new THREE.CylinderGeometry(0.12, 0.135, 1, 14).translate(0, 0.5, 0))],
      ['stone', m(new THREE.CylinderGeometry(0.19, 0.22, 0.05, 14).translate(0, 0.02, 0))],
    ],
    window: [['wood', bars(false)]],
    door: [['wood', bars(true)]],
    paper: [['paper', strip(new THREE.PlaneGeometry(1, 0.72).translate(0, 0.63, -0.02))]],
    bracket: [['wood', m(...[[0.3, 0.08, 0.1, 0, 0, 0.05], [0.56, 0.08, 0.1, 0, 0.1, 0.16], [0.09, 0.09, 0.6, 0, 0.05, 0.2]].map((q) => (light ? slim : box)(...q)))]],
    lamp: [
      [
        'lamp',
        lathe([
          [0.05, -0.23],
          [0.15, -0.19],
          [0.21, -0.08],
          [0.22, 0],
          [0.21, 0.08],
          [0.15, 0.19],
          [0.05, 0.23],
        ]),
      ],
    ],
    cap: [
      [
        'trim',
        m(
          new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16).translate(0, 0.24, 0),
          new THREE.CylinderGeometry(0.075, 0.06, 0.05, 16).translate(0, -0.24, 0),
          new THREE.CylinderGeometry(0.006, 0.006, 0.4, 5).translate(0, 0.46, 0),
          new THREE.CylinderGeometry(0.02, 0.004, 0.3, 8).translate(0, -0.42, 0),
        ),
      ],
    ],
  };
}
