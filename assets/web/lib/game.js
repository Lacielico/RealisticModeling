// The part of a game that realism depends on: a body that stands on the ground, stops at trees and slopes, and moves the same at any frame rate.
// No 3D library needed here, so it can be tested without a browser: node scripts/test_game.mjs
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * at(x, z): ground height. blocks: [[x, z, radius], ...] for trunks, rocks and houses. low: how deep one may wade.
 * area: [x, z, radius] the player stays inside. Angles in radians; yaw 0 looks to -z.
 */
export class Walker {
  constructor({ at, blocks = [], start = [0, 0], area = null, eye = 1.68, body = 0.32, walk = 1.9, run = 4.6, steep = 0.95, low = -0.45 }) {
    Object.assign(this, { at, area, eye, body, walk, run, steep, low });
    this.cells = new Map();
    this.big = 0;
    for (const b of blocks) {
      const k = this.key(b[0], b[1]);
      this.cells.has(k) ? this.cells.get(k).push(b) : this.cells.set(k, [b]);
      this.big = Math.max(this.big, b[2]);
    }
    const y = at(start[0], start[1]);
    this.now = { x: start[0], y, z: start[1] };
    this.old = { ...this.now };
    this.vx = this.vz = this.vy = 0;
    this.yaw = this.pitch = 0;
    this.onGround = true;
  }
  key(x, z) {
    return `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  }
  near(x, z) {
    const out = [],
      n = Math.ceil((this.big + this.body) / 4);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push(...(this.cells.get(this.key(x + i * 4, z + j * 4)) ?? []));
    return out;
  }
  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -1.35, 1.35);
  }
  /** One fixed step. want: {forward, side} from -1 to 1, {run, jump} true or false. */
  step(dt, want) {
    const p = this.now,
      len = Math.max(1, Math.hypot(want.forward, want.side)),
      v = (want.run ? this.run : this.walk) / len,
      s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      gx = (-s * want.forward + c * want.side) * v,
      gz = (-c * want.forward - s * want.side) * v,
      k = 1 - Math.exp(-dt * (this.onGround ? 11 : 2)); // feet grip the ground, the air does not
    Object.assign(this.old, p);
    this.vx += (gx - this.vx) * k;
    this.vz += (gz - this.vz) * k;
    let dx = this.vx * dt,
      dz = this.vz * dt;
    // too steep: slide along the slope instead of climbing it
    const e = 0.15,
      sx = (this.at(p.x + e, p.z) - this.at(p.x - e, p.z)) / (2 * e),
      sz = (this.at(p.x, p.z + e) - this.at(p.x, p.z - e)) / (2 * e),
      slope = Math.hypot(sx, sz),
      up = dx * sx + dz * sz;
    if (slope > this.steep && up > 0) {
      dx -= (sx * up) / (slope * slope);
      dz -= (sz * up) / (slope * slope);
    }
    let x = p.x + dx,
      z = p.z + dz;
    for (let i = 0; i < 2; i++)
      for (const [bx, bz, r] of this.near(x, z)) {
        const d = Math.hypot(x - bx, z - bz),
          gap = r + this.body - d;
        if (gap > 0) {
          const a = d > 1e-6 ? (x - bx) / d : 1,
            b = d > 1e-6 ? (z - bz) / d : 0;
          x += a * gap;
          z += b * gap;
        }
      }
    if (this.area) {
      const [ax, az, r] = this.area,
        d = Math.hypot(x - ax, z - az);
      if (d > r) {
        x = ax + ((x - ax) * r) / d;
        z = az + ((z - az) * r) / d;
      }
    }
    if (this.at(x, z) < this.low && this.at(x, z) < this.at(p.x, p.z)) {
      x = p.x;
      z = p.z;
      this.vx = this.vz = 0;
    }
    p.x = x;
    p.z = z;
    const g = this.at(x, z);
    if (this.onGround && want.jump) {
      this.vy = 3.1;
      this.onGround = false;
    }
    if (this.onGround)
      p.y += (g - p.y) * (1 - Math.exp(-dt * 18)); // small bumps are taken by the knees
    else {
      this.vy -= 9.8 * dt;
      p.y += this.vy * dt;
      if (p.y <= g) {
        p.y = g;
        this.vy = 0;
        this.onGround = true;
      }
    }
  }
  /** Eye position between the last two steps, so motion is smooth on a 144 Hz screen too. */
  view(mix) {
    const { old: a, now: b } = this,
      f = (k) => a[k] + (b[k] - a[k]) * mix;
    return [f('x'), f('y') + this.eye, f('z')];
  }
}

/** Fixed steps, free drawing. After a long pause it skips time instead of racing to catch up. Returns how far between two steps we are. */
export function fixedClock(step = 1 / 60, most = 5) {
  let left = 0;
  return (dt, run) => {
    left += Math.min(dt, step * most);
    let n = 0;
    while (left >= step - 1e-9 && n < most) {
      run(step);
      left -= step;
      n++;
    }
    return clamp(left / step, 0, 1);
  };
}

/** Keyboard, mouse and touch. Click to look around; on a phone the left half walks and the right half looks. */
export function controls(canvas, walker) {
  const down = new Set(),
    want = { forward: 0, side: 0, run: false, jump: false },
    touch = new Map(),
    held = (...k) => +k.some((x) => down.has(x));
  addEventListener('keydown', (e) => {
    down.add(e.code);
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => down.clear());
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') canvas.requestPointerLock?.();
    else touch.set(e.pointerId, { left: e.clientX < innerWidth / 2, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
  });
  addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === canvas) walker.look(e.movementX * 0.0022, e.movementY * 0.0022);
    const t = touch.get(e.pointerId);
    if (!t) return;
    if (!t.left) walker.look((e.clientX - t.x) * 0.005, (e.clientY - t.y) * 0.005);
    t.x = e.clientX;
    t.y = e.clientY;
  });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => touch.delete(e.pointerId));
  return () => {
    const t = [...touch.values()].find((q) => q.left);
    want.forward = t ? clamp((t.oy - t.y) / 50, -1, 1) : held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
    want.side = t ? clamp((t.x - t.ox) / 50, -1, 1) : held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    want.run = !!held('ShiftLeft', 'ShiftRight');
    want.jump = !!held('Space');
    return want;
  };
}
