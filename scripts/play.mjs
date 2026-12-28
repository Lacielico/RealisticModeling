#!/usr/bin/env node
// Play a walkable scene with real key presses and measure it: speed, stutter, and whether the body moved and stayed on the ground.
//   node play.mjs <folder or address> <out folder> [--gpu low|high] [--size 1280x720] [--params "plan=plan.json&tier=low"] [--seconds 8] [--blank] [--touch]
//   --blank also counts empty pictures (flashes); it slows the page, so measure speed without it.
//   --touch plays as a phone with two thumbs instead of keys, and checks what each thumb does.
import fs from 'node:fs';
import path from 'node:path';
import { openPage, site, withParams } from './lib/browser.mjs';

const args = process.argv.slice(2);
const opt = (key, fallback) => {
  const i = args.indexOf(`--${key}`);
  return i < 0 ? fallback : args[i + 1];
};
const has = (key) => args.includes(`--${key}`);
if (args.length < 2 || args[0].startsWith('--')) {
  console.log(
    'node play.mjs <folder or address> <out folder> [--gpu low|high] [--size 1280x720] [--params "plan=plan.json"] [--seconds 8] [--blank] [--touch]',
  );
  process.exit(2);
}
const [width, height] = opt('size', '1280x720').split('x').map(Number),
  seconds = +opt('seconds', 8);
fs.mkdirSync(args[1], { recursive: true });
const server = await site(args[0]),
  page = await openPage({ width, height, gpu: opt('gpu', 'low'), mobile: has('touch') });
let code = 0;
try {
  if (!(await page.go(withParams(server.url, `${opt('params', '')}&walk`), 60)))
    throw new Error(`The scene did not start. ${page.errors[0] ?? ''}`);
  if (!(await page.run('return !!window.realWalker')))
    throw new Error('This scene has nobody who can walk (window.realWalker is missing).');
  const key = (type, k) => page.send('Input.dispatchKeyEvent', { type, code: k, key: k });
  const shot = async (name) => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(args[1], `${name}.png`), Buffer.from(data, 'base64'));
  };
  // two thumbs: the left one walks, the right one looks; each must do only its own job
  const thumbs = async () => {
    const bad = [],
      on = new Map(),
      nap = (ms) => new Promise((r) => setTimeout(r, ms)),
      send = (type) => page.send('Input.dispatchTouchEvent', { type, touchPoints: [...on].map(([id, [x, y]]) => ({ id, x, y })) }),
      put = (id, x, y) => (on.set(id, [x, y]), send('touchStart')),
      lift = (id) => (on.delete(id), send('touchEnd')),
      slide = async (id, dx, dy, steps = 12) => {
        const [x, y] = on.get(id);
        for (let i = 1; i <= steps; i++) {
          on.set(id, [x + (dx * i) / steps, y + (dy * i) / steps]);
          await send('touchMove');
          await nap(16);
        }
      },
      now = () => page.run('const w = realWalker; return { x: w.now.x, z: w.now.z, yaw: w.yaw, pitch: w.pitch }'),
      far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
      turn = (a, b) => Math.abs(a.yaw - b.yaw) + Math.abs(a.pitch - b.pitch),
      rule = (name, ok) => (console.log(`${ok ? 'ok  ' : 'BAD '} ${name}`), ok || bad.push(name)),
      L = [width * 0.2, height * 0.7],
      R = [width * 0.75, height * 0.5];
    const help = () => page.run("return [...document.body.children].map((e) => e.innerText || '').join(' ')");
    const before = await help();
    rule('help speaks of thumbs, not keys', /thumb/i.test(before) && !/W A S D|Shift|Space/.test(before));
    let a = await now(),
      b;
    await put(1, ...L);
    await slide(1, 0, -50);
    await nap(seconds * 250);
    b = await now();
    rule('left thumb up walks forward', far(a, b) > 0.5 && (b.x - a.x) * -Math.sin(a.yaw) + (b.z - a.z) * -Math.cos(a.yaw) > 0.5);
    rule('left thumb does not turn the view', turn(a, b) < 1e-6);
    a = b;
    await put(2, ...R);
    await slide(2, -80, 0);
    await nap(seconds * 250);
    b = await now();
    rule('right thumb turns while the left one keeps walking', turn(a, b) > 0.2 && far(a, b) > 0.5);
    await lift(1);
    await nap(900); // feet need a moment to stop
    a = await now();
    await nap(500);
    b = await now();
    rule('lifting the left thumb stops the walk', far(a, b) < 0.05);
    await slide(2, 40, 20);
    b = await now();
    rule('right thumb still turns, and does not walk', turn(a, b) > 0.1 && far(a, b) < 0.05);
    await lift(2);
    a = await now();
    await nap(400);
    rule('no thumbs, no movement', far(a, await now()) < 0.05 && turn(a, await now()) < 1e-6);
    await put(3, ...L);
    await slide(3, 50, 0);
    await nap(700);
    b = await now();
    rule('left thumb sideways steps sideways', (b.x - a.x) * Math.cos(a.yaw) + (b.z - a.z) * -Math.sin(a.yaw) > 0.3);
    await lift(3);
    rule('the page did not scroll or zoom', await page.run('return scrollX === 0 && scrollY === 0 && (visualViewport?.scale ?? 1) === 1'));
    rule('the help is gone after the first touch', !/thumb|W A S D/i.test(await help()));
    return bad;
  };
  // the first moments count too: this is where materials that were not built while loading freeze the picture
  await page.run(`const c = document.querySelector('#view, canvas'), small = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
    window.blank = 0;
    const look = () => { // asked after the scene asked, so this runs right after the drawing, in the same frame
      small.clearRect(0, 0, 8, 8); small.drawImage(c, 0, 0, 8, 8);
      if (!small.getImageData(0, 0, 8, 8).data.some((v, i) => i % 4 < 3 && v > 2)) blank++;
      requestAnimationFrame(look); };
    if (${has('blank')}) requestAnimationFrame(look)`);
  const first = await page.run(`let worst = 0, last = performance.now(), from = last;
    while (performance.now() - from < 2500) { await new Promise(requestAnimationFrame); const t = performance.now(); worst = Math.max(worst, t - last); last = t; }
    return worst`);
  await shot('play-start');
  await page.run(`const w = realWalker, g = (window.playLog = { from: { ...w.now }, gaps: [], off: 0 }); let last = 0, stop = false;
    window.playStop = () => (stop = true);
    const tick = (t) => { if (last) g.gaps.push(t - last); last = t; if (w.onGround) g.off = Math.max(g.off, Math.abs(w.now.y - w.at(w.now.x, w.now.z))); if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick)`);
  const wrong = [];
  if (has('touch')) wrong.push(...(await thumbs()));
  else {
    await key('keyDown', 'KeyW');
    await new Promise((r) => setTimeout(r, seconds * 500));
    await page.run('realWalker.look(-1.1, 0)'); // a sharp turn is where hidden loading shows
    await new Promise((r) => setTimeout(r, seconds * 500));
    await key('keyUp', 'KeyW');
  }
  const g = await page.run(
    'playStop(); const p = playLog, w = realWalker.now; return { ...p, moved: Math.hypot(w.x - p.from.x, w.z - p.from.z), chip: realInfo.chip, tier: realInfo.tier, canvas: [view.width, view.height] }',
  );
  await shot('play-end');
  const s = [...g.gaps].sort((a, b) => a - b),
    at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))],
    fps = 1000 / (s.reduce((a, b) => a + b, 0) / s.length);
  console.log(`chip: ${g.chip}\nlevel ${g.tier}, drawn at ${g.canvas.join('x')}`);
  console.log(
    `speed: ${fps.toFixed(0)} a second; usual frame ${at(0.5).toFixed(1)} ms, slowest 1 in 100 ${at(0.99).toFixed(1)} ms, worst ${at(1).toFixed(0)} ms`,
  );
  console.log(`longest freeze right after loading: ${first.toFixed(0)} ms`);
  if (has('blank')) console.log(`blank pictures: ${await page.run('return window.blank')}`);
  console.log(`walked ${g.moved.toFixed(1)} m, feet at most ${(g.off * 100).toFixed(0)} cm off the ground`);
  const errors = page.errors.filter(Boolean);
  if (errors.length) console.log('page messages:', errors.slice(0, 3));
  code = g.moved < 0.5 || g.off > 0.25 || errors.length || wrong.length ? 1 : 0;
} catch (e) {
  console.error(e.message);
  code = 1;
} finally {
  await page.close();
  server.close();
}
process.exit(code);
