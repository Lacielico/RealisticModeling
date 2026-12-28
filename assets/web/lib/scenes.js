// One builder per kind of subject. Each returns {camera(t, aspect), update(t), focus, light options}. Copy the closest one and change it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MOODS, U, FX } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { real, glowing } from './materials.js';
import { makeWater } from './water.js';
import { Ripples, solveFlow, makeFloaters, makeSpray, makeBoat, afloat, swell, swellSize, hangCloth } from './life.js';
import { makeCliff, makeFalling } from './falls.js';
import { makeField } from './particles.js';
import { Grammar, box } from './build.js';
import { rng, step, makeLand, growTree, barkOf, leavesOf, scatter, blade, flower, rock, makeFish, makeDunes, makeRiver } from './nature.js';

const TAU = Math.PI * 2,
  V = (...a) => new THREE.Vector3(...a);
const lathe = (pts, n = 96) =>
  new THREE.LatheGeometry(
    new THREE.CatmullRomCurve3(
      pts.map(([x, y]) => V(x, y, 0)),
      false,
      'catmullrom',
      0.15,
    )
      .getPoints(pts.length * 8)
      .map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)),
    n,
  );
const lampLight = (scene, p, k, far = 9, c = '#ff9d4d') => {
  const l = new THREE.PointLight(c, k, far, 2);
  l.position.copy(p);
  scene.add(l);
  return l;
};
/** A faint glow in the air around a lamp. */
function halo(scene, points, size, k) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(255,170,90,${(1 - i / 10) ** 3})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const m = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(c),
    size,
    transparent: true,
    opacity: k,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), m));
}
const drifts = (plan, T) => {
  const w = plan.look.weather,
    has = plan.techniques.includes('particles');
  if (w === 'rain') return ['rain', T.bits * 5];
  if (w === 'snow') return ['snow', T.bits * 26];
  if (/firefl|glow ?worm|kunang/i.test(plan.request)) return ['fireflies', T.bits * 1.5];
  if (/ember|spark|campfire|bonfire|api unggun/i.test(plan.request)) return ['embers', T.bits * 4];
  if ((plan.scenes ?? []).includes('desert')) return ['sand', T.bits * 9];
  return has
    ? [
        /petal|sakura|blossom|flower|bunga|romantic|dream/i.test(plan.request) ? 'petals' : 'dust',
        /petal|sakura|blossom|flower|bunga|romantic|dream/i.test(plan.request) ? T.bits : T.bits * 4,
      ]
    : null;
};

function nature(scene, plan, mood, T, renderer) {
  const { seed, look } = plan,
    close = plan.subject === 'plants',
    is = (k) => (plan.scenes ?? []).includes(k),
    pond = !is('river') && (plan.techniques.includes('creatures') || /pond|kolam|koi/i.test(plan.request)),
    snow = look.weather === 'snow',
    q = plan.request,
    river = is('river') ? makeRiver(is('waterfall')) : null,
    dry = plan.subject !== 'water' && !pond && !['still-water', 'river', 'sea', 'boat'].some(is),
    forest = /forest|woods|jungle|hutan/i.test(q),
    meadow = !snow && /flower|meadow|field|garden|bunga|taman/i.test(q),
    sand = is('desert') && dry,
    L = sand
      ? makeDunes(seed, T)
      : makeLand(seed, T, { snow, dry, hills: plan.subject === 'water' ? 34 : 50, lake: close ? 26 : pond ? 24 : 36, river });
  scene.add(L.mesh);
  // walk forward from the south until the shore, and stand there
  let shore = dry ? 20 : 60;
  while (!dry && shore > -10 && L.at(0, shore) > 0.12) shore -= 0.25;
  const eye = V(0, Math.max(L.at(0, shore + 5), 0.3) + (pond ? 3.1 : river ? 2.3 : close ? 1.35 : 1.55), shore + 5);
  // a hamlet: a few cabins on level ground, left and right of the view
  const homes =
    dry && !sand && plan.also.includes('building')
      ? [
          [-13, 32, 0.5],
          [11, 37, -0.45],
          [-3, 48, 0.15],
          [24, 50, -0.7],
          [-27, 47, 0.8],
          [7, 62, -0.2],
          [-14, 66, 0.4],
        ].map(([x, d, ry]) => ({
          x,
          z: eye.z - d,
          ry,
          y: Math.min(...[-2, 2].flatMap((a) => [-2, 2].map((b) => L.at(x + a, eye.z - d + b)))),
        }))
      : [];
  if (homes.length) makeCabins(scene, homes, { snow, lamps: mood.lamps, seed });
  const blocks = homes.flatMap((h) => [-1.5, 0, 1.5].map((a) => [h.x + Math.cos(h.ry) * a, h.z - Math.sin(h.ry) * a, 2.1])); // what a player cannot walk through
  let fishes = null;
  // the rock comes first: the water, the current, the plants and the trees all depend on it
  const cliff = river?.fall ? makeCliff(L.at, river.fall, seed, { streams: T.post ? 760 : 260, fine: T.post }) : null,
    ground = (x, z) => (cliff?.inside(x, 0.2, z) ? 1 : L.at(x, z));
  const has = (k) => plan.techniques.includes(k),
    moving = []; // things to update for each moment
  if (!dry) {
    const size = L.size * 0.6,
      fall = river?.fall ?? null,
      foot = cliff ? [cliff.foot.x, cliff.foot.z + 0.6] : [-7, -62],
      flow =
        river && has('flowmap')
          ? solveFlow(ground, {
              size,
              from: fall ? [[...foot, 3.5, 1]] : [[4, -90, 9, 1]],
              to: [size / 2 - 4, 6, 14],
              foamAt: fall ? [...foot, 4.5] : null,
            })
          : null;
    if (flow) scene.userData.flow = flow.info;
    swellSize.value = pond || river ? 0.6 : is('sea') ? 2.2 : 1;
    // a boat a few metres out, where the water is deep enough
    let boat = null;
    if (is('boat')) {
      let bz = shore - (river ? 5 : 3.5);
      const bx = river ? 2.9 : 1.7;
      while (bz > shore - 14 && L.at(bx, bz) > -0.6) bz -= 0.25;
      boat = makeBoat(real, { lamp: mood.lamps > 0.5 ? mood.lamps : 0 });
      const yaw = 2.2,
        { len, beam } = boat.userData;
      boat.position.set(bx, 0, bz);
      boat.rotation.order = 'YXZ';
      let floats = true;
      FX.buoyancy = (on) => (floats = on);
      moving.push((t) => {
        const q = afloat(bx, bz, yaw, t, len, beam);
        boat.position.y = floats ? q.y : 0;
        boat.rotation.set(floats ? q.pitch : 0, yaw, floats ? q.roll : 0);
      });
      scene.add(boat);
    }
    const drift =
      has('particles') || has('flowmap')
        ? makeFloaters(Math.round(T.bits / (river ? 6 : 12)), seed + 9, {
            flow,
            height: (x, z) => (boat && Math.hypot(x - boat.position.x, z - boat.position.z) < 2 ? 1 : ground(x, z)),
            around: [river ? 3 : 0, shore - 7],
            spread: river ? 13 : 8,
            color: /sakura|blossom|cherry|romantic|petal|rose/i.test(q) ? '#f1c6d0' : '#b9853f',
          })
        : null;
    if (drift) {
      moving.push(drift.userData.update);
      scene.add(drift);
      FX.driftingLeaves = (on) => (drift.visible = on);
    }
    let rings = null;
    if (has('ripplesim')) {
      // what touches the water: the rim of the boat, fish near the top, and now and then a falling petal
      const h = (n) => (Math.sin(n * 127.1 + seed) * 43758.5453) % 1;
      rings = new Ripples(renderer, T.leaves < 2000 ? 256 : 512, (t, put) => {
        if (boat)
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU,
              f = Math.cos(a) * boat.userData.len * 0.45,
              s = Math.sin(a) * boat.userData.beam * 0.42,
              x = boat.position.x + Math.sin(2.2) * f + Math.cos(2.2) * s,
              z = boat.position.z + Math.cos(2.2) * f - Math.sin(2.2) * s;
            put(x, z, (swell(x, z, t + 0.05) - swell(x, z, t - 0.05)) * 0.16 + 0.0006 * Math.sin(t * 9.42 + i * 2), 0.22);
          }
        if (fishes)
          for (let i = 0; i < 4; i++) {
            const p = fishes.userData.at(i, t);
            put(p[0], p[2], 0.0007 * Math.sin(t * 7.85 + i), 0.12);
          }
        const k = Math.floor(t / 0.8),
          u = t / 0.8 - k;
        if (u < 0.12) put((river ? 3 : 0) + h(k) * 5, shore - 5 + h(k + 0.5) * 4, 0.006 * Math.sin((u / 0.12) * Math.PI), 0.1);
      });
      moving.push((t) => rings.to(t, eye.x, shore - 9));
    }
    if (fall) {
      const wall = new THREE.Mesh(
        cliff.geometry,
        real({ color: '#ffffff', roughness: 0.88 }, { pattern: 'cliff', bump: 1.2, wear: false, caustics: 0 }),
      );
      wall.castShadow = wall.receiveShadow = true;
      scene.add(wall);
      FX.steppedCliff = (on) => (wall.visible = on);
      scene.userData.falls = cliff.info;
      const { strands, drops } = makeFalling(mood, cliff, seed, { drops: T.post ? 26000 : 4000 });
      scene.add(strands, drops);
      FX.fallingStrands = (on) => (strands.visible = on);
      FX.fallingDrops = (on) => (drops.visible = on);
      if (has('spray')) {
        const p = makeSpray(mood, T.post ? 9000 : 1300, seed + 4, cliff);
        scene.add(p);
        FX.spray = (on) => (p.visible = on);
      }
    }
    scene.add(
      makeWater(mood, {
        size,
        land: L.map,
        scale: T.mirror,
        calm: pond ? 2.2 : 1.15,
        bend: T.post && has('water'),
        ripples: rings,
        flow,
        fall: cliff?.foot,
      }),
    );
    FX.wetShore = (on) => (U.uShore.value = +on);
    FX.dancingLight = (on) => (U.uCausK.value = +on);
    U.uCausK.value = +has('caustics');
    if (!has('caustics')) delete FX.dancingLight;
  }
  if (!sand) FX.lightThrough = (on) => (U.uGlow.value = +on);
  const blossom = /sakura|blossom|cherry|romantic/i.test(q),
    autumn = /autumn|fall colou?r|maple|musim gugur/i.test(plan.request),
    cols = blossom ? ['#f3c3cd', '#fff0f0'] : autumn ? ['#a8441a', '#d99a35'] : snow ? ['#c3cbd0', '#f4f7fa'] : ['#3c5420', '#6f8433'];
  const bark = real({ color: '#5b4636', roughness: 0.93 }, { pattern: 'stone', scale: 5, bump: 0.5, wind: 'leaf', axis: 'y' }),
    leaf = real(
      { color: '#ffffff', vertexColors: true, roughness: blossom ? 0.7 : 0.55, side: THREE.DoubleSide },
      { pattern: 'none', wind: 'leaf', glow: blossom ? 0.7 : 0.9, wear: false },
    );
  const each = Math.ceil((T.trees * (forest ? 1.7 : 1)) / T.kinds);
  for (let k = 0; k < (sand ? 0 : T.kinds); k++) {
    const tall = !blossom && k % 2,
      many = snow ? 12 : 7,
      few = snow ? 0.4 : 1,
      sk = growTree(seed + k * 31, tall ? { trunk: 3.4, crown: [2.1, 3.4, 2.1], points: 380, clumps: 8, base: 0.19 } : {});
    const gb = barkOf(sk, 7, 0.011),
      far = barkOf(sk, 4, 0.03),
      gf = leavesOf(sk, seed + k, Math.max(500, T.leaves / many), { size: T.leaves < 2000 ? 0.55 : 0.4, petal: blossom, colors: cols }),
      gl = leavesOf(sk, seed + k, T.leaves * few, {
        size: (T.leaves < 2000 ? 0.4 : T.leaves < 12000 ? 0.165 : 0.13) * (blossom ? 0.75 : snow ? 0.55 : 1),
        petal: blossom,
        colors: cols,
      }),
      spots = [],
      r0 = rng(seed + k * 7);
    for (let i = 0; i < 4000 && spots.length < each; i++) {
      const a = r0() * TAU,
        d = forest ? 5 + r0() ** 0.8 * 62 : 20 + r0() * 78,
        x = Math.cos(a) * d * 1.25,
        z = forest ? eye.z - Math.abs(Math.sin(a) * d) - 1 : Math.sin(a) * d - 14,
        y = L.at(x, z);
      if (
        y < 0.7 ||
        y > 17 ||
        L.slope(x, z) > 0.62 ||
        cliff?.inside(x, y, z, 0.8) ||
        homes.some((h) => Math.hypot(h.x - x, h.z - z) < 7 || (Math.abs(h.x - x) < 4 && z > h.z)) ||
        (forest ? Math.abs(x + Math.sin(z * 0.12) * 2) < 2.4 : Math.abs(x) < 7 + (eye.z - z) * 0.12 && z > -4) ||
        z > eye.z + 3
      )
        continue;
      spots.push([x, y - 0.1, z, 0.9 + r0() * 0.85]);
    }
    if (k === 0) {
      const s = close ? -1 : 1,
        z = eye.z - (close ? 6.5 : 8);
      let x = s * (close ? 2.6 : 6.4);
      while (Math.abs(x) < 16 && L.at(x, z) < 0.35) x += s * 0.4;
      spots[0] = [x, L.at(x, z) - 0.1, z, close ? 1.05 : 1.25];
    }
    if (k === 1 && close) {
      const x = 6.8,
        z = eye.z - 12;
      spots[0] = [x, L.at(x, z) - 0.1, z, 1.15];
    }
    blocks.push(...spots.map((q) => [q[0], q[2], 0.24 * q[3]]));
    const dist = (q) => Math.hypot(q[0] - eye.x, q[2] - eye.z),
      near = spots.filter((q) => dist(q) < 22),
      rest = spots.filter((q) => dist(q) >= 22);
    for (const [g, m, list] of [
      [gb, bark, near],
      [gl, leaf, near],
      [far, bark, rest],
      [gf, leaf, rest],
    ])
      if (list.length)
        scatter(g, m, list.length, seed + k, (i) => ({ p: list[i].slice(0, 3), s: list[i][3], ry: i * 2.4 }), {
          scene,
          shadow: list === near,
          tint: m === leaf ? 0.1 : 0.05,
        }).userData.noAO = list === rest;
  }
  const gm = real(
      { color: snow ? '#b9b7a4' : '#7f8f3c', vertexColors: true, roughness: 0.65, side: THREE.DoubleSide },
      { pattern: 'none', wind: 'grass', glow: 0.8, wear: false },
    ),
    patch = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.7 + Math.sin(z * 0.9) * 2) * Math.cos(z * 0.6);
  if (!sand)
    scatter(
      blade(T.blades > 20000 ? 4 : 2),
      gm,
      T.blades,
      seed + 5,
      (i, r) => {
        const d = 0.8 + r() ** 1.7 * 30,
          a = -Math.PI / 2 + (r() - 0.5) * 2.4,
          x = eye.x + Math.cos(a) * d,
          z = eye.z + 1 + Math.sin(a) * d,
          y = L.at(x, z);
        if (
          y < 0.1 ||
          L.slope(x, z) > 0.8 ||
          homes.some((h) => Math.hypot(h.x - x, h.z - z) < 3.4) ||
          r() > (snow ? 0.55 * patch(x, z) - 0.36 : 0.25 + patch(x, z))
        )
          return null;
        const tall = (0.16 + patch(x, z) * 0.3 + r() * 0.14) * (y < 0.35 ? 1.5 : 1) * (snow ? 0.6 : 1) * step(0.6, 3.4, d) + 0.05;
        return { p: [x, y - 0.02, z], s: [1 + d * 0.07, tall, 1], tilt: 0.5 };
      },
      { scene, tint: 0.25 },
    );
  if (meadow)
    for (const [k, c] of ['#f4f0e6', '#e8a0b4', '#c9452f', '#8d86d6'].entries())
      scatter(
        flower(k % 2 ? 5 : 7),
        real(
          { color: c, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide },
          { pattern: 'none', wind: 'grass', glow: 0.8, wear: false },
        ),
        Math.round(T.blades / 14),
        seed + 80 + k,
        (i, r) => {
          const d = 1.1 + r() ** 1.5 * 34,
            a = -Math.PI / 2 + (r() - 0.5) * 2.2,
            x = eye.x + Math.cos(a) * d,
            z = eye.z + 1 + Math.sin(a) * d,
            y = L.at(x, z);
          if (
            y < 0.3 ||
            r() > 0.12 + 1.1 * step(0.35, 0.8, 0.5 + 0.5 * Math.sin(x * 0.55 + k * 1.7 + Math.sin(z * 0.6)) * Math.cos(z * 0.5 + k * 2.3))
          )
            return null;
          const s = 0.3 + r() * 0.22;
          return { p: [x, y - 0.02, z], s: [s * 1.25, s * step(0.3, 2.6, d) + 0.1, s * 1.25], tilt: 0.5 };
        },
        { scene, tint: 0.12 },
      );
  const stone = real(
    { color: snow ? '#a9adb2' : '#8f8a80', roughness: 0.86 },
    { pattern: 'stone', scale: 1.6, bump: 1.2, caustics: dry ? null : 0 },
  );
  if (cliff) {
    // tufts on the dry ledges and along the top
    const each = T.post ? 26 : 10,
      tuft = cliff.perches;
    scatter(
      blade(3),
      gm,
      tuft.length * each,
      seed + 66,
      (i, r) => {
        const p = tuft[(i / each) | 0],
          a = r() * TAU,
          d = r() * 0.32;
        return { p: [p[0] + Math.cos(a) * d * 1.3, p[1], p[2] + Math.sin(a) * d * 0.5], s: [1.7, 0.22 + r() * 0.4, 1.7], tilt: 1.1 };
      },
      { scene, tint: 0.3 },
    );
  }
  for (let k = 0; k < 3; k++)
    scatter(
      rock(seed + k),
      sand ? real({ color: '#8a6a4c', roughness: 0.92 }, { pattern: 'stone', scale: 1.6, bump: 1.2, caustics: null }) : stone,
      sand ? 3 : 26,
      seed + 60 + k,
      (i, r) => {
        const a = r() * TAU,
          d = r() * 11,
          x = Math.cos(a) * d * 1.6,
          z = shore - 1 + Math.sin(a) * d * 0.6,
          y = L.at(x, z);
        if (y < -0.9 || (y > 0.5 && !dry) || (dry && r() > 0.3) || (Math.abs(x) < 1.6 && z > shore)) return null;
        const s = 0.12 + r() ** 3 * 1.0;
        if (s > 0.35) blocks.push([x, z, s * 0.5]);
        return { p: [x, y + s * 0.08, z], s, tilt: 0.5 };
      },
      { scene, shadow: true },
    );
  const fish =
    pond || (river && has('creatures'))
      ? makeFish(T.bits > 300 ? (river ? 14 : 26) : 9, seed, {
          center: [river ? -1.4 : 0, shore - (river ? 5.5 : 4.2)],
          spread: river ? 3 : 2.8,
          depth: [-0.4, -0.14],
          size: river ? 0.75 : 1.05,
        })
      : null;
  if (fish) {
    scene.add(fish);
    fishes = fish;
    FX.fish = (on) => (fish.visible = on);
  }
  const look2 = pond
    ? V(0, -0.4, shore - 4.2)
    : dry
      ? V(0, eye.y + (meadow || homes.length ? 0.1 : sand ? 0.7 : 1.1), eye.z - 20)
      : V(close ? -0.4 : 0, close ? 2.3 : 2.1, eye.z - 20);
  return {
    // grass, stones and sharp shadows are only made around the start, so the walk ends there too
    walk: { at: L.at, blocks, start: [eye.x, eye.z], area: [eye.x, eye.z - 9, 20] },
    reach: 24,
    center: [0, 0, eye.z - 10],
    fov: pond ? 46 : close ? 50 : 42,
    focus: { ao: 0.7, dof: close ? 0.00006 : 0, at: V(-2.6, 2, eye.z - 6.5) },
    box: [16, 9, 16],
    update: (t) => {
      fish?.userData.update(t);
      for (const f of moving) f(t);
    },
    camera: (t, c) => {
      c.position.set(eye.x + Math.sin((t / 8) * TAU) * 0.22, eye.y + Math.sin((t / 8) * TAU + 1) * 0.05, eye.z);
      c.lookAt(look2);
    },
  };
}

/** Small timber cabins: log walls, a gable roof with a thick lid of snow, lit windows with bars. All seven are drawn as copies. */
function makeCabins(scene, homes, { snow, lamps, seed }) {
  const W = 4.4,
    D = 3.6,
    H = 2.2,
    up = 1.5,
    logs = [],
    roof = [],
    lid = [],
    glass = [],
    frame = [],
    stone = [box(W + 0.3, 0.7, D + 0.3, 0, -0.2, 0, 0.05), box(0.6, 2, 0.6, 1.2, H + 1.2, -0.5, 0.05)],
    r = rng(seed + 9);
  for (let i = 0; i < 10; i++) {
    const y = 0.24 + i * 0.21,
      log = (l) => new THREE.CylinderGeometry(0.115, 0.12, l, 9).rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      logs.push(log(W + 0.5).translate((r() - 0.5) * 0.1, y, (s * D) / 2));
      logs.push(
        log(D + 0.5)
          .rotateY(Math.PI / 2)
          .translate((s * W) / 2, y + 0.1, (r() - 0.5) * 0.1),
      );
    }
  }
  for (let i = 0; i < 8; i++)
    for (const s of [-1, 1]) logs.push(box(0.08, 0.2, D * (1 - (i + 0.5) / 8), (s * W) / 2, H + 0.1 + (i + 0.5) * (up / 8), 0, 0.01)); // gable boards
  const pitch = Math.atan2(up + 0.12, D / 2),
    slope = Math.hypot(up, D / 2) + 0.55,
    tilt = (g, s, lift) =>
      g
        .translate(0, lift, -slope / 2 + 0.03)
        .rotateX(-pitch)
        .rotateY(s > 0 ? Math.PI : 0)
        .translate(0, H + up + 0.12, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) roof.push(tilt(box((W + 1.1) / 9 - 0.015, 0.06, slope, ((i - 4) * (W + 1.1)) / 9, 0, 0, 0.012), s, 0));
    if (snow) lid.push(tilt(box(W + 1.2, 0.27, slope + 0.08, 0, 0, 0, 0.12), s, 0.15));
  }
  if (snow) lid.push(box(0.72, 0.18, 0.72, 1.2, H + 2.26, -0.5, 0.08));
  const pane = (x, z, w, h, side) => {
    const at = (g) => (side ? g.rotateY(Math.PI / 2) : g).translate(x, 1.35, z);
    glass.push(at(box(w, h, 0.02)));
    for (const k of [-1, 0, 1]) {
      frame.push(at(box(0.06, h + 0.12, 0.09, (k * w) / 2, 0, 0.03)));
      if (k) frame.push(at(box(w + 0.2, 0.07, 0.12, 0, (k * h) / 2, 0.03)));
    }
    frame.push(at(box(w, 0.04, 0.07, 0, 0, 0.03)));
  };
  pane(-1.2, D / 2 + 0.11, 0.8, 0.8);
  pane(1.35, D / 2 + 0.11, 0.8, 0.8);
  pane(W / 2 + 0.12, 0, 0.8, 0.8, true);
  pane(-W / 2 - 0.12, 0, 0.8, 0.8, true);
  frame.push(box(0.86, 1.8, 0.1, 0.1, 1, D / 2 + 0.1, 0.02));
  const join = (l) =>
      mergeGeometries(
        l.map((g) => {
          g = g.index ? g.toNonIndexed() : g;
          for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
          return g;
        }),
      ),
    put = (l, m) =>
      l.length &&
      scatter(join(l), m, homes.length, seed, (i) => ({ p: [homes[i].x, homes[i].y + 0.1, homes[i].z], s: 1, ry: homes[i].ry }), {
        scene,
        shadow: true,
        tint: 0.08,
      });
  const wood = (c) => real({ color: c, roughness: 0.86 }, { pattern: 'wood', scale: 1, bump: 1.4 });
  put(logs, wood('#6b4a31'));
  put(roof, wood('#4a3a30'));
  put(frame, wood('#33261d'));
  put(stone, real({ color: '#857f78', roughness: 0.9 }, { pattern: 'stone', scale: 2, bump: 1.4 }));
  put(lid, real({ color: '#ffffff', roughness: 0.8 }, { pattern: 'plaster', scale: 0.8, bump: 2, wear: false, wet: false }));
  put(glass, lamps > 0.3 ? glowing('#ffa552', 1.4 + lamps * 2.6) : real({ color: '#1c2226', roughness: 0.08 }, { pattern: 'none' }));
  if (lamps > 0.3) {
    const front = homes.map((h) => V(h.x + Math.sin(h.ry) * 2.6, h.y + 1.35, h.z + Math.cos(h.ry) * 2.6));
    for (const p of front.slice(0, 3)) lampLight(scene, p, 5 * lamps, 11);
  }
}

/** Paper lit from inside: brightest near the lamp, darker at the edges, with faint fibres. */
function lampPaper(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPap; varying float vRoom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPap = position.xy; vRoom = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9, 78.2, 37.7))) * 4375.5);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPap; varying float vRoom;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        { vec2 q = (vPap - vec2((vRoom - .5) * .35, .5)) * vec2(1.7, 1.9); float f = sin(vPap.x * 190. + sin(vPap.y * 31.) * 2.) * sin(vPap.y * 140. + vPap.x * 23.);
          totalEmissiveRadiance *= (.30 + 1.05 * exp(-dot(q, q) * 1.5)) * (1. + f * .05) * (.8 + .35 * vRoom); totalEmissiveRadiance.b *= .75 + .25 * exp(-dot(q, q) * 2.); }`,
      );
  };
  m.customProgramCacheKey = () => 'lampPaper';
  return m;
}

/** Three wooded ridges in the distance, so the ground does not simply end at the sky. */
function farHills(scene, seed, light) {
  const r = rng(seed + 5);
  [
    [-34, 3.2, '#04070d'],
    [-62, 8.5, '#080d18'],
    [-105, 17, '#101829'],
  ].forEach(([z, h, color], k) => {
    const W = Math.abs(z) * 3.4 + 60,
      n = 900,
      a = [r() * 9, r() * 9, r() * 9],
      p = [],
      id = [];
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * W,
        u = (x / h) * 0.42,
        tree = Math.abs(Math.sin(x * (2.6 - k * 0.7) + a[0])) * Math.abs(Math.sin(x * (4.1 - k) + a[1])) * (1.5 - k * 0.25) + r() * 0.16,
        y = h * (0.62 + 0.3 * Math.sin(u * 0.9 + a[0]) + 0.2 * Math.sin(u * 2.1 + a[1]) + 0.08 * Math.sin(u * 5.3 + a[2])) + tree;
      p.push(x, -1, z, x, y, z);
      if (i < n) id.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(id);
    g.computeVertexNormals();
    const hill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide }));
    if (light) hill.layers.set(1); // left out of the puddle mirror
    scene.add(hill);
  });
}

function building(scene, plan, mood, T) {
  const night = mood.lamps,
    wetK = plan.look.wet,
    g = new Grammar(plan.seed, T.bits < 300),
    tower = /tower|pagoda|menara/i.test(plan.request);
  g.building(
    tower ? { w: 5.6, d: 5.6, storeys: 5, bays: 3, side: 3, h: 2.3, shrink: 0.86 } : { w: 11, d: 7, storeys: 2, bays: 5, side: 3 },
  );
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = s * 3.4,
        z = 8.2 + i * 3.6;
      g.put('garden', x, 0, z);
      g.lamps.push(V(x, 1.34, z));
    }
  if (mood.storm && !tower) {
    // a courtyard wall with a tiled cap behind the building
    g.add('stone', box(64, 0.4, 0.7, 0, 0.2, -9, 0.03));
    g.add('plaster', box(64, 1.5, 0.4, 0, 1.1, -9, 0.02));
    g.add('wood', box(64, 0.14, 0.5, 0, 1.86, -9, 0.02));
    for (const q of [-1, 1]) g.add('tile', box(64, 0.07, 0.62, 0, 2.1, -9 + q * 0.26, 0.02).translate(0, -2.1, 9 - q * 0.26).rotateX(q * 0.42).translate(0, 2.08, -9 + q * 0.26));
    g.add('tile', box(64, 0.16, 0.2, 0, 2.24, -9, 0.05));
    for (let i = -118; i <= 118; i++) g.put('tileEnd', i * 0.27, 1.97, -8.44, 0);
    for (let i = -14; i <= 14; i++) g.add('wood', box(0.16, 1.5, 0.48, i * 2.2, 1.1, -9, 0.02));
  }
  const red = /red|chinese|vermil|merah/i.test(plan.request),
    lit = night ? 1.5 + night * 1.6 : 0;
  g.build(scene, {
    stone: real({ color: '#9a9387', roughness: 0.85 }, { pattern: 'stone', scale: 1.2 }),
    wood: real({ color: red ? '#6b1f17' : '#5a3b28', roughness: 0.55 }, { pattern: 'wood', scale: 1, axis: 'y' }),
    tile: real({ color: '#4b5560', roughness: 0.6, side: THREE.DoubleSide }, { pattern: 'plaster', scale: 2 }),
    trim: real({ color: '#d9b268', metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }, { pattern: 'metal' }),
    plaster: real({ color: '#a89c88', roughness: 0.9 }, { pattern: 'plaster', scale: 1, bump: 1.4 }),
    paint: real({ color: '#1d5f5c', roughness: 0.5, side: THREE.DoubleSide }, { pattern: 'wood', scale: 2, bump: 0.5 }),
    paper: lampPaper(glowing('#ffb56b', lit * 0.3)),
    lamp: glowing('#ff8a3c', lit * 1.5),
    paperBox: glowing('#ffb366', lit * 0.55),
  });
  if (mood.storm) farHills(scene, plan.seed, T.bits < 300);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2),
    real({ color: '#8a857b', roughness: 0.82 }, { pattern: 'paving', bump: 1 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);
  if (wetK > 0.2) scene.add(makeWater(mood, { size: 70, level: 0.004, mode: 'puddle', scale: T.mirror, strength: wetK }));
  if (night) {
    const n = T.bits > 300 ? 4 : 2,
      hung = g.lamps.length - 6,
      pick = [hung - 2, 1, hung, hung + 3].map((i) => g.lamps[i]).slice(0, n);
    pick.forEach((p) => lampLight(scene, p.clone().add(V(0, -0.1, 0.45)), night * (36 / n)));
    halo(scene, g.lamps, 1.9, 0.2 * night);
  }
  const sk = growTree(plan.seed, { trunk: 2.4 }),
    bark = real({ color: '#4d3b2e', roughness: 0.92 }, { pattern: 'stone', scale: 5, bump: 0.5, wind: 'leaf', axis: 'y' }),
    pink = /sakura|blossom|flower/i.test(plan.request),
    leaf = real(
      { color: '#ffffff', vertexColors: true, roughness: 0.6, side: THREE.DoubleSide },
      { pattern: 'none', wind: 'leaf', glow: 0.8, wear: false },
    ),
    gl = leavesOf(sk, 3, T.leaves, {
      size: T.leaves < 2000 ? 0.38 : T.leaves < 12000 ? 0.165 : 0.13,
      petal: pink,
      colors: pink ? ['#f0bcc8', '#fff0f0'] : ['#34491d', '#5f7430'],
    }),
    at = [
      [-9.5, 0, 6, 1.25],
      [10.5, 0, 3.5, 1.35],
      [-13, 0, -4, 1.6],
      [14, 0, -6, 1.6],
    ];
  for (const [q, m] of [
    [barkOf(sk, 8, 0.01), bark],
    [gl, leaf],
  ])
    scatter(q, m, 4, 1, (i) => ({ p: at[i].slice(0, 3), s: at[i][3], ry: i * 1.9 }), { scene, shadow: true, tint: 0.06 });
  return {
    reach: 22,
    center: [0, 3, 3],
    fov: tower ? 46 : 40,
    focus: { ao: 0.6, at: V(0, 3, 4) },
    box: [18, 9, 18],
    camera: (t, c, a) => {
      const back = (a < 1 ? 31 : 20.5) + (tower ? 4 : 0);
      c.position.set(Math.sin((t / 8) * TAU) * 0.35 - 1.6, 1.75, back);
      c.lookAt(0.3, tower ? 8 : 4.1, 0);
    },
  };
}

function interior(scene, plan, mood, T) {
  const cozy = mood.lamps,
    wood = real({ color: '#8a5c3b', roughness: 0.5 }, { pattern: 'wood', axis: 'x', wet: false }),
    dark = real({ color: '#4a3022', roughness: 0.48 }, { pattern: 'wood', axis: 'x', scale: 1.4, wet: false }),
    wall = real({ color: '#b9a68c', roughness: 0.9 }, { pattern: 'plaster', bump: 1.4, wet: false }),
    brass = real({ color: '#d9b878', metalness: 1, roughness: 0.3, side: THREE.DoubleSide }, { pattern: 'metal', wet: false }),
    add = (g, m, o = {}) => {
      const q = new THREE.Mesh(g, m);
      q.castShadow = q.receiveShadow = true;
      if (o.position) q.position.copy(o.position);
      scene.add(q);
      return q;
    };
  for (let i = 0; i < 24; i++)
    add(
      box(0.268, 0.05, 9, -2.9 + i * 0.27, -0.025, 0, 0.006),
      real({ color: ['#6d4a31', '#7a5437', '#5f4029'][i % 3], roughness: 0.42 }, { pattern: 'wood', axis: 'z', wet: false }),
    );
  add(box(1.2, 4, 0.2, -2.6, 2, -2.5), wall);
  add(box(1.2, 4, 0.2, 2.75, 2, -2.5), wall);
  add(box(4.2, 0.95, 0.2, 0.1, 0.45, -2.5), wall);
  add(box(4.2, 0.9, 0.2, 0.1, 3.55, -2.5), wall);
  add(box(0.2, 4, 9, -3, 2, 1), wall);
  add(box(0.2, 4, 9, 3.2, 2, 1), wall);
  add(box(4.3, 0.07, 0.42, 0.1, 0.95, -2.35), dark);
  for (let i = 0; i <= 3; i++) add(box(0.06, 2.2, 0.09, -1.95 + i * 1.367, 2.03, -2.48), dark);
  for (const y of [0.98, 2.45, 3.1]) add(box(4.1, 0.05, 0.08, 0.1, y, -2.48), dark);
  // the window: rain on glass, with soft lights of the street far outside
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(4.1, 2.3),
    new THREE.ShaderMaterial({
      fog: false,
      uniforms: { uTime: U.uTime, uWet: U.uWet, uNoise: U.uNoise },
      vertexShader:
        'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uWet; varying vec2 vU; varying vec3 vW;\n${mood.glsl}\nvec2 drops(vec2 p, float n){ vec2 g = p * vec2(n, n * .55), i = floor(g); float r = h31(vec3(i.x, 7., n)); g.y += uTime * (.10 + r * .22) + r * 9.; i = floor(g); vec2 f = fract(g) - .5; float k = h31(vec3(i, n)); vec2 o = vec2(k - .5, h31(vec3(i, n + 3.)) - .5) * .5; float d = length((f - o) * vec2(1., .62)), s = .07 + .13 * k; return step(.45, k) * (f - o) * smoothstep(s, 0., d) * .55; }
void main(){ vec2 p = vU * vec2(4.1, 2.3); vec2 o = (drops(p, 9.) + drops(p + 3.3, 17.) + drops(p + 7.7, 31.) * .8) * uWet; vec3 d = normalize(vW - cameraPosition); vec2 q = p * .9 + d.xy * 2.2 - o * .9; vec3 c = mix(skyBase(vec3(0., .12, -1.)) * .55, skyBase(vec3(0., .7, -1.)) * .8, smoothstep(.3, 2.6, q.y)); for (int i = 0; i < 16; i++) { vec3 r = vec3(h31(vec3(float(i), 1., 2.)), h31(vec3(float(i), 3., 4.)), h31(vec3(float(i), 5., 6.))); float R = .10 + r.z * .14, l = length(q - vec2(r.x * 4.6 - .4, .25 + r.y * 1.35)); c = mix(c, mix(vec3(1., .30, .05), vec3(1., .58, .20), r.z) * ${(0.1 + cozy * 0.45).toFixed(2)}, smoothstep(R, R * .72, l) * (.40 + .25 * smoothstep(.3 * R, R, l))); } c *= 1. - .45 * smoothstep(.004, .03, -o.y); c += (vec3(.10, .15, .24) + c * .5) * smoothstep(.004, .03, o.y); /* each drop: bright above, dark below */ gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }),
  );
  street.position.set(0.1, 2.03, -2.56);
  scene.add(street);
  if (plan.techniques.includes('clothsim')) {
    // two curtains, simulated once when the page opens, held by a tie on the outer side
    const airs = [];
    for (const side of [1, -1]) {
      const c = hangCloth({ w: 1.35, h: 2.75, side, tie: 0.36, seed: plan.seed + side, wind: 0.5 + plan.look.wind }),
        o = new THREE.Mesh(
          c.geometry,
          real(
            { color: '#e9e2d4', roughness: 0.8, sheen: 0.6, sheenRoughness: 0.5, sheenColor: '#ffffff', side: THREE.DoubleSide },
            { pattern: 'cloth', glow: 0.9, wet: false, sway: c },
          ),
        );
      o.position.set(side > 0 ? -2.12 : 0.97, 3.3, -2.2);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      o.userData.noAO = true;
      scene.add(o);
      airs.push(o);
      scene.userData.cloth = c.info;
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 4.7, 16).rotateZ(Math.PI / 2), brass);
    rail.position.set(0.1, 3.32, -2.2);
    scene.add(rail);
    FX.curtains = (on) => airs.forEach((o) => (o.visible = on));
    FX.lightThrough = (on) => (U.uGlow.value = +on);
  }
  const table = 0.74;
  add(new THREE.CylinderGeometry(0.62, 0.6, 0.045, 96).translate(0, table, 0), wood, { position: V(0.35, 0, 0.1) });
  add(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 24).translate(0.35, 0.36, 0.1), dark);
  add(new THREE.CylinderGeometry(0.28, 0.3, 0.03, 48).translate(0.35, 0.015, 0.1), dark);
  const glaze = real(
      { color: '#dfe3e2', roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide },
      { pattern: 'plaster', scale: 3, bump: 0.2, wet: false },
    ),
    cup = (x, z, s = 1) => {
      const g = new THREE.Group(),
        a = new THREE.Mesh(
          lathe([
            [0, 0],
            [0.026, 0],
            [0.03, 0.004],
            [0.036, 0.02],
            [0.043, 0.055],
            [0.045, 0.074],
            [0.0435, 0.0745],
            [0.041, 0.055],
            [0.033, 0.016],
            [0, 0.012],
          ]),
          glaze,
        ),
        b = new THREE.Mesh(
          lathe([
            [0, 0.002],
            [0.045, 0.003],
            [0.075, 0.012],
            [0.078, 0.014],
            [0.074, 0.0155],
            [0.04, 0.007],
            [0, 0.006],
          ]),
          glaze,
        ),
        h = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0042, 12, 32, 4.4).rotateZ(-2.2).translate(0.05, 0.044, 0), glaze),
        c = new THREE.Mesh(
          new THREE.CircleGeometry(0.041, 48).rotateX(-Math.PI / 2).translate(0, 0.063, 0),
          real({ color: '#4a2817', roughness: 0.12 }, { pattern: 'none', wet: false, vary: 0.03 }),
        );
      a.position.y = h.position.y = c.position.y = 0.006;
      g.add(a, b, h, c);
      g.traverse((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true;
      });
      g.position.set(x, table + 0.0235, z);
      g.scale.setScalar(s);
      scene.add(g);
      return g;
    };
  cup(0.28, 0.42, 1.25);
  cup(0.68, 0.18, 1.2).rotation.y = 2;
  add(
    lathe([
      [0, 0],
      [0.03, 0],
      [0.04, 0.03],
      [0.034, 0.09],
      [0.016, 0.13],
      [0.018, 0.16],
    ]),
    real({ color: '#6f8791', roughness: 0.3, clearcoat: 0.5 }, { pattern: 'plaster', scale: 3, wet: false }),
    { position: V(0.02, table + 0.0235, 0.02) },
  );
  const sprig = growTree(plan.seed, { trunk: 0.6, crown: [0.7, 0.8, 0.7], points: 70, seg: 0.12, base: 0.03, clumps: 3 }),
    sp = new THREE.Group();
  sp.add(
    new THREE.Mesh(barkOf(sprig, 5), dark),
    new THREE.Mesh(
      leavesOf(sprig, 4, 260, { size: 0.26, colors: ['#5b7345', '#93a86f'] }),
      real(
        { color: '#fff', vertexColors: true, roughness: 0.6, side: THREE.DoubleSide },
        { pattern: 'none', glow: 0.7, wet: false, wear: false },
      ),
    ),
  );
  sp.scale.setScalar(0.17);
  sp.position.set(0.02, table + 0.15, 0.02);
  sp.traverse((o) => (o.castShadow = true));
  scene.add(sp);
  const seat = real(
    { color: '#5f7480', roughness: 0.85, sheen: 0.8, sheenRoughness: 0.45, sheenColor: '#a9bcc6' },
    { pattern: 'cloth', wet: false },
  );
  add(new THREE.CylinderGeometry(0.21, 0.2, 0.08, 48).translate(-0.62, 0.47, 0.5), seat);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.78;
    add(new THREE.CylinderGeometry(0.014, 0.018, 0.46, 12).translate(-0.62 + Math.cos(a) * 0.15, 0.22, 0.5 + Math.sin(a) * 0.15), dark);
  }
  const lamps = [V(-1.0, 2.12, -0.9), V(0.45, 1.92, -0.5), V(1.75, 2.2, -1.2)];
  lamps.forEach((p, i) => {
    add(
      lathe([
        [0.02, 0.13],
        [0.05, 0.12],
        [0.11, 0.05],
        [0.16, -0.05],
        [0.157, -0.05],
        [0.1, 0.045],
        [0.02, 0.1],
      ]),
      brass,
      { position: p },
    );
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.038, 24, 16), glowing('#ffb066', 4 + cozy * 7));
    b.position.copy(p).add(V(0, -0.01, 0));
    scene.add(b);
    add(new THREE.CylinderGeometry(0.004, 0.004, 2, 6).translate(0, 1.13, 0), dark, { position: p.clone() });
    const l = lampLight(scene, p.clone().add(V(0, -0.07, 0)), 0.8 + cozy * 3.4, 7, '#ffb981');
    if (i === 1 && T.samples > 2) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.bias = -0.002;
      l.shadow.radius = 6;
    }
  });
  halo(scene, lamps, 0.75, 0.16 + cozy * 0.14);
  lampLight(scene, V(0.6, 2.2, 3.2), 2 + cozy * 2.5, 8, '#ffc596');
  const fill = new THREE.HemisphereLight('#6c7d92', '#6a4428', 0.45 + cozy * 0.25);
  scene.add(fill);
  return {
    reach: 6,
    center: [0, 1, 0],
    dome: false,
    fov: 40,
    focus: { ao: 0.25, dome: false, dof: 0.0005, at: V(0.28, 0.8, 0.42) },
    box: [5, 3, 5],
    drift: cozy || plan.techniques.includes('particles') ? ['dust', T.bits * 0.35] : null,
    camera: (t, c, a) => {
      c.position.set(-0.3 + Math.sin((t / 8) * TAU) * 0.045, 1.24 + Math.sin((t / 8) * TAU + 1) * 0.012, a < 1 ? 2.95 : 2.25);
      c.lookAt(0.28, 1.08, -0.6);
    },
  };
}

/**
 * Coloured liquid or thick glass. The ray is bent on the way in, bounces inside the box, and loses colour with every centimetre
 * (Beer-Lambert), so thin places are pale and long paths are deep. Cheap: a few lines of arithmetic, no extra render.
 */
function liquid(color, [w, h, d], y0, { wall, floor }) {
  const c = new THREE.Color(color),
    m = new THREE.ShaderMaterial({
      uniforms: {
        uK: { value: new THREE.Vector3(...c.toArray().map((x) => -Math.log(Math.max(0.004, x)) * 2.4)) },
        uB: { value: new THREE.Vector3(w / 2, h / 2, d / 2) },
        uWall: { value: new THREE.Color(wall) },
        uFloor: { value: new THREE.Color(floor) },
      },
      vertexShader: `varying vec3 o, n, e; void main(){ o = position - vec3(0., ${(y0 + h / 2).toFixed(4)}, 0.); n = normal; e = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - vec3(0., ${(y0 + h / 2).toFixed(4)}, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uK, uB, uWall, uFloor; varying vec3 o, n, e; uniform mat4 modelMatrix;
// what a ray meets after it leaves: the table if it comes down close by, else the wall, with soft lights left and right
vec3 room(vec3 v, vec3 p){ vec3 r = normalize(mat3(modelMatrix) * v); float down = (p.y + uB.y + .08) / max(-r.y, 1e-3), lamp = 1.6 * smoothstep(.62, .8, -r.x * .8 + r.y * .4) + 1. * smoothstep(.9, .96, r.x); return mix(uFloor * (.45 + .5 * smoothstep(0., .5, down)), uWall * (.95 + .3 * r.y) + vec3(1., .98, .94) * lamp, smoothstep(.8, 1.3, down)); }
void main(){ vec3 N = normalize(n), I = normalize(o - e), v = refract(I, N, .75), p = clamp(o, .03 - uB, uB - .03), T = vec3(1.), c = vec3(0.); float F = .02 + .98 * pow(1. - max(dot(-I, N), 0.), 5.);
  for (int i = 0; i < 4; i++) { vec3 s = (sign(v) * uB - p) / (v + sign(v) * 1e-5); float t = min(s.x, min(s.y, s.z)); vec3 q = p + v * t, k = t == s.x ? vec3(sign(v.x), 0., 0.) : t == s.y ? vec3(0., sign(v.y), 0.) : vec3(0., 0., sign(v.z)); T *= exp(-uK * t); vec3 w = refract(v, -k, 1.333); if (dot(w, w) > .01) { c += T * room(w, q) * .94; T *= .06; } v = reflect(v, k); p = q; }
  c = c * (1. - F) + room(reflect(I, N), o) * F * .6; gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
  return m;
}

async function product(scene, plan, mood, T) {
  const q = plan.request,
    lux = plan.look.shine > 0.55 || /expens|luxur|premium|mewah|elegan/i.test(q),
    group = new THREE.Group(),
    add = (g, m, p = group) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      p.add(o);
      return o;
    },
    bg = lux ? '#2b333c' : '#e2e0db',
    table = /\btable|desk|counter|\bshelf|meja/i.test(q)
      ? /wood|oak|walnut|kayu/i.test(q)
        ? 'wood'
        : /marble|marmer/i.test(q)
          ? 'marble'
          : /stone|granite|slate|concrete|rock|batu/i.test(q)
            ? 'stone'
            : 'wood'
      : null;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    pts.push(
      t < 0.4
        ? [4 - (t / 0.4) * 6, 0]
        : t < 0.7
          ? [-2 - Math.sin(((t - 0.4) / 0.3) * 1.5708) * 2, 2 - Math.cos(((t - 0.4) / 0.3) * 1.5708) * 2]
          : [-4, 2 + ((t - 0.7) / 0.3) * 6],
    );
  }
  const cyc = new THREE.PlaneGeometry(1, 1, 1, 40),
    P = cyc.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const k = Math.round((0.5 - P.getY(i)) * 40),
      [z, y] = pts[40 - k];
    P.setXYZ(i, P.getX(i) * 24, y - (table ? 1.5 : 0), z - (table ? 1.5 : 0));
  }
  cyc.computeVertexNormals();
  if (cyc.attributes.normal.getY(P.count - 1) < 0) {
    cyc.index.array.reverse();
    cyc.computeVertexNormals();
  }
  add(
    cyc,
    real({ color: bg, roughness: 0.85, side: THREE.DoubleSide }, { pattern: 'plaster', bump: 0.25, scale: 2, wear: false, wet: false }),
    scene,
  );
  let top = 0;
  if (table) {
    // a real table: thick top, soft worn edge, more roughness detail near the lens than anything else in the picture
    const look = { wood: ['#8a5f3c', 'wood', 1.4, 0.5], stone: ['#77756f', 'stone', 2.4, 0.42], marble: ['#e6e2db', 'marble', 1, 0.16] }[
      table
    ];
    add(
      box(4.6, 0.16, 2.1, 0, -0.08, -0.1, 0.02),
      real(
        { color: look[0], roughness: look[3], ...(table === 'marble' && { clearcoat: 0.5, clearcoatRoughness: 0.1 }) },
        { pattern: look[1], scale: look[2], bump: table === 'marble' ? 0 : 0.7, wear: false },
      ),
      scene,
    );
  } else if (lux) {
    top = 0.16;
    add(
      new THREE.CylinderGeometry(0.8, 0.82, 0.16, 128).translate(0, 0.08, 0),
      real({ color: '#8d9298', roughness: 0.55 }, { pattern: 'stone', scale: 2.2, bump: 0.5, wear: false }),
      scene,
    );
  }
  let height = 1.25;
  if (plan.model) {
    const o = (await new GLTFLoader().loadAsync(plan.model)).scene,
      b = new THREE.Box3().setFromObject(o),
      s = b.getSize(V()),
      k = 1.25 / Math.max(s.x, s.y, s.z);
    o.scale.setScalar(k);
    const c = b.getCenter(V());
    o.position.set(-c.x * k, -b.min.y * k, -c.z * k);
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      // most models come with one even roughness, which reads as plastic. Keep their colours and pictures, add smudges and fine wear
      const a = m.material;
      if (a?.isMeshStandardMaterial && !a.roughnessMap && !a.transmission && !a.transparent) {
        const keep = {};
        for (const k of [
          'color',
          'map',
          'normalMap',
          'normalScale',
          'aoMap',
          'metalnessMap',
          'metalness',
          'roughness',
          'emissive',
          'emissiveMap',
          'emissiveIntensity',
          'side',
          'vertexColors',
          'alphaTest',
          'flatShading',
        ])
          if (a[k] != null) keep[k] = a[k];
        m.material = real(keep, { pattern: 'none', scale: 1.6 * k, axis: 'x', wear: false, wet: false, vary: 0.2 });
      }
    });
    height = s.y * k;
    group.add(o);
  } else if (/mug|cup|gelas|cangkir/i.test(q)) {
    height = 0.8;
    const m = real(
      { color: '#7f98a8', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.DoubleSide },
      { pattern: 'plaster', scale: 5, bump: 0.35 },
    );
    add(
      lathe([
        [0, 0],
        [0.3, 0],
        [0.335, 0.03],
        [0.35, 0.12],
        [0.35, 0.74],
        [0.337, 0.755],
        [0.322, 0.74],
        [0.32, 0.1],
        [0, 0.06],
      ]),
      m,
    );
    add(new THREE.TorusGeometry(0.19, 0.042, 20, 64, 3.5).scale(1, 1.15, 1).rotateZ(-1.75).translate(0.35, 0.38, 0), m);
    add(
      new THREE.CircleGeometry(0.32, 64).rotateX(-Math.PI / 2).translate(0, 0.64, 0),
      real({ color: '#3c2013', roughness: 0.1 }, { pattern: 'none', vary: 0.03 }),
    );
  } else if (/\bring|cincin|jewel/i.test(q)) {
    height = 0.95;
    const m = real({ color: '#e3c290', metalness: 1, roughness: 0.2 }, { pattern: 'metal', vary: 0.1 });
    add(new THREE.TorusGeometry(0.38, 0.045, 48, 200).scale(1, 1, 1.5).translate(0, 0.43, 0), m);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      add(
        new THREE.CapsuleGeometry(0.01, 0.09, 6, 12)
          .rotateZ(-Math.cos(a) * 0.35)
          .rotateX(Math.sin(a) * 0.35)
          .translate(Math.cos(a) * 0.105, 0.89, Math.sin(a) * 0.105),
        m,
      );
    }
    add(
      new THREE.CylinderGeometry(0.075, 0.13, 0.045, 12).translate(0, 0.945, 0).toNonIndexed(),
      new THREE.MeshPhysicalMaterial({
        color: '#eef5ff',
        roughness: 0.0,
        transmission: 0.6,
        ior: 2.4,
        thickness: 0.1,
        flatShading: true,
        iridescence: 0.4,
        envMapIntensity: 2.2,
      }),
    );
    add(
      new THREE.ConeGeometry(0.13, 0.13, 12).rotateX(Math.PI).translate(0, 0.857, 0).toNonIndexed(),
      new THREE.MeshPhysicalMaterial({
        color: '#dfeaff',
        roughness: 0.0,
        ior: 2.4,
        flatShading: true,
        envMapIntensity: 2.2,
        metalness: 0.4,
      }),
    );
  } else {
    const glass = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.03,
        transmission: 1,
        thickness: 0.18,
        ior: 1.5,
        attenuationColor: new THREE.Color('#cfe0ea'),
        attenuationDistance: 2.2,
        specularIntensity: 1,
        envMapIntensity: 1.3,
      }),
      W = 0.74,
      H = 0.92,
      D = 0.3,
      metal = real({ color: '#ddc394', metalness: 1, roughness: 0.27 }, { pattern: 'metal', axis: 'y', scale: 1, vary: 0.09 });
    height = 1.42;
    const slab = (w, h, d, r, y) => {
      const s = new THREE.Shape(),
        x = w / 2 - r,
        z = d / 2 - r;
      s.absarc(x, z, r, 0, 1.5708);
      s.absarc(-x, z, r, 1.5708, 3.1416);
      s.absarc(-x, -z, r, 3.1416, 4.7124);
      s.absarc(x, -z, r, 4.7124, 6.2832);
      const b = Math.min(0.03, r * 0.5);
      return new THREE.ExtrudeGeometry(s, {
        depth: h - b * 2,
        bevelEnabled: true,
        bevelSize: b,
        bevelThickness: b,
        bevelOffset: -b,
        bevelSegments: 6,
        curveSegments: 20,
      })
        .rotateX(-Math.PI / 2)
        .translate(0, y + b, 0);
    };
    add(slab(W, H, D, 0.09, 0), glass).castShadow = true;
    const inner = [W - 0.13, H * 0.66, D - 0.12];
    add(
      slab(...inner, 0.06, 0.075),
      liquid('#e8903a', inner, 0.075, {
        wall: lux ? '#b3a592' : bg /* a light card behind a dark bottle, as photographers do: without it the liquid turns black */,
        floor: table ? { wood: '#8a5f3c', stone: '#77756f', marble: '#e6e2db' }[table] : bg,
      }),
    ).receiveShadow = false;
    // light that passed through the liquid lands as an amber patch inside the shadow
    const way = mood.dir.clone().multiplyScalar(-1 / mood.dir.y),
      spill = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: new THREE.Color('#cf8a24') } },
          vertexShader:
            'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'uniform vec3 uC; varying vec2 q; void main(){ float r = dot(q, q), k = exp(-r * 3.) * (.55 + 1.1 * exp(-pow((q.x + q.y * .35) * 5., 2.))) * smoothstep(1., .5, r); gl_FragColor = vec4(uC * k * .6, 1.); }',
        }),
      );
    spill.scale.set(0.95, 1, 0.6);
    spill.position.set(way.x * 0.62, top + 0.004, way.z * 0.5);
    spill.rotation.y = Math.atan2(-way.z, way.x);
    spill.renderOrder = 3;
    scene.add(spill);
    FX.colouredShadow = (on) => (spill.visible = on);
    add(new THREE.CylinderGeometry(0.115, 0.115, 0.07, 64).translate(0, H + 0.03, 0), metal);
    add(
      new THREE.CylinderGeometry(0.008, 0.008, 0.72, 10).translate(0, 0.52, 0),
      real({ color: '#e9ecec', roughness: 0.3 }, { pattern: 'none', wet: false }),
    );
    add(
      slab(0.34, 0.36, 0.25, 0.05, H + 0.065),
      real({ color: '#2c333c', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 }, { pattern: 'none', vary: 0.05, wet: false }),
    );
    add(slab(0.352, 0.034, 0.262, 0.054, H + 0.075), metal);
    const label = add(
      new THREE.PlaneGeometry(0.34, 0.3).translate(0, 0.46, D / 2 + 0.002),
      real({ color: '#f1ede4', roughness: 0.7 }, { pattern: 'plaster', scale: 8, bump: 0.2, wear: false, wet: false }),
    );
    label.castShadow = false;
    label.material.transparent = true; // drawn after the glass, so it is not also seen refracted through it
    const print = metal.clone();
    print.onBeforeCompile = metal.onBeforeCompile;
    print.transparent = true;
    for (const [w, y] of [
      [0.2, 0.52],
      [0.12, 0.47],
      [0.15, 0.39],
    ])
      add(new THREE.PlaneGeometry(w, 0.008).translate(0, y, D / 2 + 0.0035), print).castShadow = false;
  }
  let turned = 0;
  group.position.y = top;
  group.rotation.y = -0.32;
  scene.add(group);
  return {
    reach: 3,
    center: [0, 0.5, 0],
    dome: false,
    softboxes: true,
    fov: 26,
    focus: { ao: 0.18, dome: false, dof: 0.00022, at: V(0, top + height * 0.5, 0.15) },
    box: [7, 4, 11],
    drift: /dust|particle|sparkl|glitter|partikel|debu/i.test(q) ? ['gold', T.bits * 9] : null,
    update: (t) => {
      group.rotation.y = turned - 0.32 + Math.sin((t / 8) * TAU) * 0.35;
    },
    turn: (by) => {
      turned += by;
    },
    camera: (t, c, a) => {
      c.position.set(0.5, top + height * 0.75 + 0.15, (a < 1 ? 6.6 : 4.4) * (0.55 + height * 0.36));
      c.lookAt(0, top + height * 0.47, 0);
    },
  };
}

function fabric(scene, plan) {
  const q = plan.request,
    sheen = plan.look.shine > 0.5 || /silk|satin|sutra/i.test(q),
    pick =
      [
        [/red|merah/i, '#8f2430'],
        [/blue|biru|navy/i, '#5f83ab'],
        [/green|hijau/i, '#5f7a62'],
        [/pink/i, '#d9a3ae'],
        [/black|hitam/i, '#23252a'],
        [/gold|emas|champagne/i, '#cdb588'],
        [/white|putih|ivory|cream/i, '#ece6d8'],
      ].find(([r]) => r.test(q))?.[1] ?? '#8fa9bd',
    velvet = /velvet|velour|beludru/i.test(q),
    dye = new THREE.Color(pick).multiplyScalar(/dark|deep|gelap/i.test(q) ? 0.42 : 1);
  const g = new THREE.PlaneGeometry(9, 5.6, 520, 220);
  g.setAttribute(
    'tangent',
    new THREE.Float32BufferAttribute(
      new Float32Array(g.attributes.position.count * 4).fill(0).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 1 : 0)),
      4,
    ),
  );
  const matte = plan.look.shine < 0.3,
    m = real(
      {
        color: dye,
        specularIntensity: velvet ? 0.15 : matte ? 0.5 : 1,
        roughness: velvet ? 0.9 : matte ? 0.72 : sheen ? 0.42 : 0.6,
        sheen: velvet ? 1 : 0.4,
        sheenRoughness: velvet ? 0.28 : 0.4,
        sheenColor: velvet ? dye.clone().multiplyScalar(2.2) : dye.clone().lerp(new THREE.Color('#fff'), 0.3),
        anisotropy: sheen && !velvet ? (matte ? 0.25 : 0.6) : 0,
        side: THREE.DoubleSide,
      },
      { pattern: 'cloth', wind: 'cloth', glow: 0.12, wear: false, wet: false, vary: 0.06, axis: 'x' },
    ),
    o = new THREE.Mesh(g, m);
  o.receiveShadow = true;
  o.frustumCulled = false;
  scene.add(o);
  const key = new THREE.DirectionalLight('#fff0dd', 2.4);
  key.position.set(-5, 3.2, 2.2);
  scene.add(key);
  return {
    reach: 6,
    center: [0, 0, 0],
    fov: 34,
    dome: false,
    softboxes: true,
    focus: { ao: 0.35, dome: false },
    drift: null,
    box: [4, 3, 4],
    camera: (t, c) => {
      c.position.set(Math.sin((t / 8) * TAU) * 0.05, 0, 4.6);
      c.lookAt(0, 0, 0);
    },
  };
}

/** A page of particles. The words choose the shape; the pointer pushes them gently aside. */
function particles(scene, plan, mood, T) {
  const q = plan.request,
    shape = /galax|nebula|spiral|galaksi/i.test(q)
      ? 'galaxy'
      : /globe|sphere|planet|ball|orb|earth|bola/i.test(q)
        ? 'globe'
        : /wave|ocean|sea|terrain|gelombang|ombak/i.test(q)
          ? 'wave'
          : 'veil',
    light = /\b(white|bright|light) (background|page|theme|site)|putih/i.test(q);
  const pairs = [
      [/gold|emas|champagne|luxur/i, ['#c98f45', '#ffdca0', '#14100b']],
      [/green|hijau/i, ['#4f9c7a', '#d8f0a8', '#07130f']],
      [/red|merah|fire|ember/i, ['#b8402c', '#ffb36b', '#160908']],
      [/pink|rose|romantic/i, ['#c98aa0', '#ffd9d0', '#1a0f14']],
      [/blue|biru|cyan|tech/i, ['#4f8fe0', '#bfe4ff', '#06101f']],
    ],
    colors = (pairs.find(([r]) => r.test(q)) ?? [0, ['#7fa8dc', '#ffcf9a', '#0a1220']])[1].slice();
  if (light) {
    colors[0] = '#' + new THREE.Color(colors[0]).multiplyScalar(0.5).getHexString();
    colors[1] = '#' + new THREE.Color(colors[1]).multiplyScalar(0.45).getHexString();
    colors[2] = '#f1efea';
  }
  const f = makeField(shape, T.post ? (T.shadow > 3000 ? 170000 : 100000) : 32000, plan.seed, { colors, light }),
    want = V(),
    ray = V(),
    eye = { x: 0, y: 0 },
    see = { x: 0, y: 0 };
  scene.add(f.group);
  let push = 0,
    last = 0;
  return {
    reach: 6,
    center: [0, 0, 0],
    fov: 42,
    dome: false,
    focus: { ao: false, dome: false },
    box: [8, 6, 8],
    drift: null,
    point(x, y, cam) {
      see.x = x;
      see.y = y;
      ray.set(x, y, 0.5).unproject(cam).sub(cam.position).normalize();
      want.copy(cam.position).addScaledVector(ray, 8);
      push = 0.8;
    },
    update(t) {
      const k = U.live ? 1 - Math.exp(-Math.min(0.1, Math.abs(t - last)) * 5) : 0;
      last = t;
      eye.x += (see.x - eye.x) * k;
      eye.y += (see.y - eye.y) * k;
      f.hand.x += (want.x - f.hand.x) * k;
      f.hand.y += (want.y - f.hand.y) * k;
      f.hand.z += (want.z - f.hand.z) * k;
      f.hand.w += (push - f.hand.w) * k;
      push *= 1 - k * 0.15;
    },
    camera(t, c, a) {
      const far = a < 1 ? 1.35 : 1,
        w = (t / 8) * TAU,
        high = shape === 'galaxy' ? 4.2 : shape === 'wave' ? 0.7 : 0.4;
      c.position.set(Math.sin(w) * 0.25 + eye.x * 0.5, high + Math.cos(w) * 0.1 + eye.y * 0.3, (shape === 'globe' ? 8 : 8.4) * far);
      c.lookAt(0, shape === 'wave' ? -0.5 : 0, 0);
    },
  };
}

export const SCENES = {
  particles,
  landscape: nature,
  water: nature,
  plants: nature,
  building,
  interior,
  product,
  fabric,
  texture: product,
};
export { drifts, MOODS };
