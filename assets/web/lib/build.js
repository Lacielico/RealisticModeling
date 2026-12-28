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

export class Grammar {
  constructor(seed) {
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
      this.add('trim', box(w + 0.42, 0.04, 0.24, 0, y + h - 0.15, (s * d) / 2, 0.005));
    }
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
    const P = parts();
    for (const k in this.many)
      for (const [mat, g] of P[k]) {
        const im = add(new THREE.InstancedMesh(g, mats[mat], this.many[k].length));
        this.many[k].forEach((m, i) => im.setMatrixAt(i, m));
        im.computeBoundingSphere();
        if (mat === 'lamp') im.castShadow = false;
      }
    return this;
  }
}
function parts() {
  const m = (...g) => mergeGeometries(g.map(strip)),
    bars = (door) => {
      const o = [box(1, 0.03, 0.09, 0, 0.015, 0), box(1, 0.03, 0.09, 0, 0.985, 0), box(1, 0.03, 0.08, 0, door ? 0.34 : 0.28, 0)];
      for (const x of door ? [-0.485, 0, 0.485] : [-0.485, 0.485]) o.push(box(0.035, 1, 0.09, x, 0.5, 0));
      const y0 = door ? 0.34 : 0.28;
      for (let i = 1; i < 8; i++) o.push(box(0.012, 1 - y0, 0.045, i / 8 - 0.5, (1 + y0) / 2, 0.01, 0.002));
      for (let i = 1; i < 5; i++) o.push(box(1, 0.01, 0.045, 0, y0 + (i / 5) * (1 - y0), 0.01, 0.002));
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
  return {
    post: [
      ['wood', m(new THREE.CylinderGeometry(0.12, 0.135, 1, 14).translate(0, 0.5, 0))],
      ['stone', m(new THREE.CylinderGeometry(0.19, 0.22, 0.05, 14).translate(0, 0.02, 0))],
    ],
    window: [['wood', bars(false)]],
    door: [['wood', bars(true)]],
    paper: [['paper', strip(new THREE.PlaneGeometry(1, 0.72).translate(0, 0.63, -0.02))]],
    bracket: [['wood', m(box(0.3, 0.08, 0.1, 0, 0, 0.05), box(0.56, 0.08, 0.1, 0, 0.1, 0.16), box(0.09, 0.09, 0.6, 0, 0.05, 0.2))]],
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
