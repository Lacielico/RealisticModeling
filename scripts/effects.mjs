#!/usr/bin/env node
// Prove that every effect reaches the picture: draw the same moment with one effect off, and count the pixels that change.
//   node effects.mjs <folder or address> <out folder> [--size 960x540] [--gpu low|high] [--params "tier=high"] [--time 3] [--only ripples,spray] [--stills]
// The page needs window.renderAt(seconds) and window.effects = { name: (on) => {...} }. An effect called "water" marks the water area.
import fs from 'node:fs';
import path from 'node:path';
import { openPage, site, withParams } from './lib/browser.mjs';
const a = process.argv.slice(2),
  opt = (k, d) => {
    const i = a.indexOf('--' + k);
    return i < 0 ? d : a[i + 1];
  };
if (a.length < 2 || a[0].startsWith('--')) {
  console.log(
    'usage: node effects.mjs <folder or address> <out folder> [--size 960x540] [--gpu low|high] [--params "tier=high"] [--time 3] [--only ripples,spray] [--stills]',
  );
  process.exit(2);
}
const [w, h] = opt('size', '960x540').split('x').map(Number),
  t = +opt('time', 3),
  only = opt('only', ''),
  stills = a.includes('--stills');
fs.mkdirSync(a[1], { recursive: true });
setTimeout(() => {
  console.error('Stopped: the page did not answer. The graphics chip may be busy; try a smaller --size.');
  process.exit(3);
}, 170000).unref();
const s = await site(a[0]),
  p = await openPage({ width: w, height: h, gpu: opt('gpu', 'low') });
let code = 0;
try {
  if (!(await p.go(withParams(s.url, opt('params', '') + '&still'), 90))) throw new Error('the scene did not start: ' + p.errors[0]);
  const r = await p.run(`
    const fx = window.effects ?? {}, view = document.querySelector('#view, canvas'), W = 480, H = Math.round(480 * view.height / view.width);
    const pad = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    // always start from a settled state, so two pictures of one moment are the same
    const draw = (time) => { renderAt(time); renderAt(time); pad.drawImage(view, 0, 0, W, H); return pad.getImageData(0, 0, W, H).data; };
    const diff = (x, y, mask, k) => { let n = 0, all = 0; for (let i = 0; i < x.length; i += 4) { if (mask && !mask[i >> 2]) continue; all++; if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > k) n++; } return +(100 * n / Math.max(1, all)).toFixed(1); };
    const png = () => view.toDataURL('image/jpeg', .9);
    const base = draw(${t}), full = png(), out = { same: diff(base, draw(${t}), null, 0), rows: {}, pics: { full } };
    let mask = null;
    if (fx.water) { fx.water(false); const dry = draw(${t}); fx.water(true); mask = new Uint8Array(W * H); for (let i = 0; i < mask.length; i++) { const k = i * 4; mask[i] = Math.abs(base[k] - dry[k]) + Math.abs(base[k + 1] - dry[k + 1]) + Math.abs(base[k + 2] - dry[k + 2]) > 6; } out.water = +(100 * mask.reduce((q, v) => q + v, 0) / mask.length).toFixed(1); if (out.water < 1) mask = null; }
    for (const k of Object.keys(fx)) { if (k === 'water' || ${JSON.stringify(only)} && !${JSON.stringify(only.split(','))}.includes(k)) continue; fx[k](false); const off = draw(${t}); if (${stills}) out.pics[k] = png(); fx[k](true); out.rows[k] = { picture: diff(base, off, null, 5), ...(mask ? { water: diff(base, off, mask, 5) } : {}) }; }
    out.back = diff(base, draw(${t}), null, 0);
    const later = draw(${t} + .5); out.moving = { picture: diff(base, later, null, 6), ...(mask ? { water: diff(base, later, mask, 6) } : {}) };
    return out;`);
  console.log(`same moment drawn twice differs by ${r.same} %, and by ${r.back} % after all switches were put back (both must be 0)`);
  if (r.water !== undefined) console.log(`water fills ${r.water} % of the picture`);
  console.table(r.rows);
  console.log('changes within half a second (%):', JSON.stringify(r.moving));
  const weak = Object.keys(r.rows).filter((k) => Math.max(r.rows[k].picture, r.rows[k].water ?? 0) < 0.2);
  if (weak.length) console.log('Hidden here, too weak, or not connected: ' + weak.join(', ') + '. Look closer, or try another view.');
  for (const [k, v] of Object.entries(r.pics))
    fs.writeFileSync(path.join(a[1], `effect-${k === 'full' ? 'all-on' : 'without-' + k}.jpg`), Buffer.from(v.split(',')[1], 'base64'));
  if (r.same || r.back) code = 1;
  for (const e of [...new Set(p.errors)].filter(Boolean).slice(0, 4)) console.log(e);
} catch (e) {
  console.error(String(e.message || e));
  code = 1;
} finally {
  await p.close();
  s.close();
}
process.exit(code);
