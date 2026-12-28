#!/usr/bin/env node
// Play a walkable scene with real key presses and measure it: speed, stutter, and whether the body moved and stayed on the ground.
//   node play.mjs <folder or address> <out folder> [--gpu low|high] [--size 1280x720] [--params "plan=plan.json&tier=low"] [--seconds 8] [--blank]
//   --blank also counts empty pictures (flashes); it slows the page, so measure speed without it.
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
    'node play.mjs <folder or address> <out folder> [--gpu low|high] [--size 1280x720] [--params "plan=plan.json"] [--seconds 8] [--blank]',
  );
  process.exit(2);
}
const [width, height] = opt('size', '1280x720').split('x').map(Number),
  seconds = +opt('seconds', 8);
fs.mkdirSync(args[1], { recursive: true });
const server = await site(args[0]),
  page = await openPage({ width, height, gpu: opt('gpu', 'low') });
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
  await key('keyDown', 'KeyW');
  await new Promise((r) => setTimeout(r, seconds * 500));
  await page.run('realWalker.look(-1.1, 0)'); // a sharp turn is where hidden loading shows
  await new Promise((r) => setTimeout(r, seconds * 500));
  await key('keyUp', 'KeyW');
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
  code = g.moved < 0.5 || g.off > 0.25 || errors.length ? 1 : 0;
} catch (e) {
  console.error(e.message);
  code = 1;
} finally {
  await page.close();
  server.close();
}
process.exit(code);
