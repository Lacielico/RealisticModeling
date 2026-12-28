#!/usr/bin/env node
// Look at a scene as a real visitor sees it: full-size stills, frame rate, graphics chip, triangle count and errors.
//   node capture.mjs <folder or address> <out folder> [--size 1280x720] [--dpr 1] [--gpu low|high] [--mobile] [--times 0,3] [--params "tier=high"] [--name shot] [--fps]
import fs from 'node:fs';
import path from 'node:path';
import { openPage, site, withParams } from './lib/browser.mjs';
const a = process.argv.slice(2),
  opt = (k, d) => {
    const i = a.indexOf('--' + k);
    return i < 0 ? d : a[i + 1];
  },
  has = (k) => a.includes('--' + k);
if (a.length < 2 || a[0].startsWith('--')) {
  console.log(
    'usage: node capture.mjs <folder or address> <out folder> [--size 1280x720] [--dpr 1] [--gpu low|high] [--mobile] [--times 0,3] [--params "tier=high"] [--name shot] [--fps]',
  );
  process.exit(2);
}
const [w, h] = opt('size', has('mobile') ? '390x844' : '1280x720')
    .split('x')
    .map(Number),
  out = a[1],
  name = opt('name', 'shot'),
  times = opt('times', '0').split(',').map(Number);
fs.mkdirSync(out, { recursive: true });
setTimeout(
  () => {
    console.error('Stopped: the page did not answer. The graphics chip may be busy; try a smaller --size or tier=low.', p?.errors ?? '');
    process.exit(3);
  },
  (+opt('wait', 60) + 40) * 1000,
).unref();
let p;
const s = await site(a[0]);
p = await openPage({ width: w, height: h, dpr: +opt('dpr', has('mobile') ? 2 : 1), gpu: opt('gpu', 'low'), mobile: has('mobile') });
const t0 = Date.now();
let bad = false;
try {
  const ready = await p.go(withParams(s.url, opt('params', '') + (has('fps') ? '' : '&still')), +opt('wait', 60)),
    res = { ready, seconds: +((Date.now() - t0) / 1000).toFixed(1) };
  bad = !ready;
  if (ready) {
    res.info = await p.run('return window.realInfo');
    if (has('fps'))
      res.fps = await p.run(
        'await new Promise(r=>setTimeout(r,7000)); let n=0,m=0,a=performance.now(),l=a; await new Promise(r=>{const f=()=>{n++;const q=performance.now();m=Math.max(m,q-l);l=q;q-a<4000?requestAnimationFrame(f):r()};requestAnimationFrame(f)}); return Math.round(n/4)+" frames a second, slowest frame "+Math.round(m)+" ms"',
      );
    else
      for (const t of times) {
        const f = path.join(out, `${name}-${t}.png`);
        const u = await p.run(`renderAt(${t}); renderAt(${t}); return document.querySelector('#view, canvas').toDataURL('image/png')`);
        fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
        console.log('saved', f);
      }
  }
  if (has('fps') || !ready) await p.shot(path.join(out, `${name}-page.png`));
  res.errors = [...new Set(p.errors)].filter(Boolean).slice(0, 4);
  console.log(JSON.stringify(res, null, 1));
  bad ||= res.errors.some((e) => /error/i.test(e));
} finally {
  await p.close();
  s.close();
}
process.exit(bad ? 1 : 0);
