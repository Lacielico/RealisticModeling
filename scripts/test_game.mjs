#!/usr/bin/env node
// Checks the walking rules without a browser: node scripts/test_game.mjs
import assert from 'node:assert/strict';
import { Walker, fixedClock } from '../assets/web/lib/game.js';

const go = { forward: 1, side: 0, run: false, jump: false },
  flat = () => 0;
const walk = (w, seconds, want = go, hz = 60) => {
  for (let i = 0; i < seconds * hz; i++) w.step(1 / hz, want);
  return w.now;
};
const tests = {
  'walks at walking speed'() {
    const p = walk(new Walker({ at: flat }), 10);
    assert(Math.abs(-p.z - 18.8) < 0.3, `went ${-p.z} m`);
  },
  'walking diagonally is not faster'() {
    const p = walk(new Walker({ at: flat }), 10, { ...go, side: 1 });
    assert(Math.hypot(p.x, p.z) < 19.1);
  },
  'feet follow the ground'() {
    const at = (x, z) => Math.sin(z * 0.4) * 0.8,
      w = new Walker({ at });
    for (let i = 0; i < 900; i++) {
      w.step(1 / 60, go);
      assert(Math.abs(w.now.y - at(w.now.x, w.now.z)) < 0.12, 'floats or sinks');
    }
  },
  'never enters a trunk, and slides past it'() {
    const blocks = [
        [0.1, -5, 0.4],
        [-0.6, -9, 0.9],
      ],
      w = new Walker({ at: flat, blocks });
    for (let i = 0; i < 900; i++) {
      w.step(1 / 60, { ...go, run: true });
      for (const [x, z, r] of blocks) assert(Math.hypot(w.now.x - x, w.now.z - z) > r + 0.3, 'inside a trunk');
    }
    assert(w.now.z < -15, 'stuck');
  },
  'does not climb a cliff'() {
    const w = new Walker({ at: (x, z) => Math.max(0, -z - 5) * 2 });
    assert(walk(w, 10).y < 0.8);
  },
  'stops before deep water'() {
    const at = (x, z) => 0.5 + z * 0.1,
      p = walk(new Walker({ at }), 20);
    assert(at(p.x, p.z) > -0.5);
  },
  'jumps and lands'() {
    const w = new Walker({ at: flat });
    let top = 0;
    w.step(1 / 60, { ...go, jump: true });
    for (let i = 0; i < 90; i++) {
      w.step(1 / 60, go);
      top = Math.max(top, w.now.y);
    }
    assert(top > 0.3 && top < 0.7 && w.onGround);
  },
  'same path at 30, 60 and 144 pictures a second'() {
    const ends = [30, 60, 144].map((fps) => {
      const w = new Walker({ at: (x, z) => Math.sin(z * 0.3) * 0.5, blocks: [[0.2, -6, 0.4]] }),
        clock = fixedClock();
      for (let i = 0; i < fps * 8; i++) clock(1 / fps, (dt) => w.step(dt, go));
      return w.now.z;
    });
    assert(Math.max(...ends) - Math.min(...ends) < 0.1, ends.join(' '));
  },
  'a long pause does not cause a race to catch up'() {
    let n = 0;
    fixedClock()(30, () => n++);
    assert.equal(n, 5);
  },
};
let bad = 0;
for (const [name, run] of Object.entries(tests))
  try {
    run();
    console.log('ok  ', name);
  } catch (e) {
    bad++;
    console.log('FAIL', name, e.message);
  }
console.log(`${Object.keys(tests).length - bad} of ${Object.keys(tests).length} walking rules hold`);
process.exit(bad ? 1 : 0);
