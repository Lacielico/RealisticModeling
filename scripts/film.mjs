#!/usr/bin/env node
// Turn a scene into a real video, frame by frame, so it never stutters and looks the same on every device.
//   node film.mjs <folder or address> <out folder> [--seconds 8] [--fps 30] [--size 1920x1080] [--samples 12] [--quick] [--loop] [--name film]
//                 [--params "plan=plan.json"] [--gpu high|low] [--start 0] [--fade 1] [--crf 20] [--no-av1]
//   --samples: pictures averaged into every frame (soft edges, motion blur, lens, sun). 12 to 16 for the final film, --quick for a first look.
// Makes <name>.mp4 (plays everywhere), <name>-av1.mp4 (smaller, newer browsers) and <name>.webp (first frame, shown while loading).
// The page must offer window.renderAt(seconds), as assets/web/main.js does.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { openPage, site, withParams, hasFfmpeg } from './lib/browser.mjs';

const args = process.argv.slice(2);
const opt = (key, fallback) => {
  const i = args.indexOf(`--${key}`);
  return i < 0 ? fallback : args[i + 1];
};
const has = (key) => args.includes(`--${key}`);
if (args.length < 2 || args[0].startsWith('--')) {
  console.log(
    fs
      .readFileSync(new URL(import.meta.url), 'utf8')
      .split('\n')
      .slice(1, 8)
      .map((l) => l.slice(3))
      .join('\n'),
  );
  process.exit(2);
}
if (!hasFfmpeg()) {
  console.error('ffmpeg is missing. Install it (https://ffmpeg.org/download.html) and run this again.');
  process.exit(2);
}

const [width, height] = opt('size', '1920x1080').split('x').map(Number);
const fps = +opt('fps', 30),
  seconds = +opt('seconds', 8),
  samples = has('quick') ? 1 : +opt('samples', 12);
let ss = +opt('ss', has('quick') || samples > 1 ? 1 : 2);
const start = +opt('start', 0),
  crf = +opt('crf', 20);
const loop = has('loop'),
  fade = loop ? +opt('fade', 1) : 0,
  frames = Math.round((seconds + fade) * fps);
const outDir = args[1],
  name = opt('name', 'film'),
  master = path.join(outDir, `${name}-master.mkv`);
if (width % 2 || height % 2) {
  console.error('Width and height must be even numbers.');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

function ffmpeg(list, input = 'ignore') {
  const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...list], { stdio: [input, 'inherit', 'pipe'] });
  let said = '';
  child.stderr.on('data', (d) => {
    said = (said + d).slice(-2000);
  });
  child.done = new Promise((ok, no) => {
    child.on('error', no);
    child.on('close', (code) => (code ? no(new Error(`ffmpeg: ${said}`)) : ok()));
  });
  child.done.catch(() => {});
  return child;
}
// Colours are converted once and labelled, or players guess and the film looks washed out.
const TAGS = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];
const YUV = 'out_color_matrix=bt709:out_range=tv';

const server = await site(args[0]),
  page = await openPage({ width, height, dpr: 1, gpu: opt('gpu', 'high') });
try {
  const load = async () => {
    if (
      !(await page.go(
        withParams(
          server.url,
          `${opt('params', '')}&tier=${/tier=/.test(opt('params', '')) ? new URLSearchParams(opt('params')).get('tier') : 'film'}&ss=${ss}&samples=${samples}&fps=${fps}&still`,
        ),
        90,
      ))
    )
      throw new Error(`The scene did not start. ${page.errors.slice(0, 3).join(' | ')}`);
    return page.run('return window.realInfo');
  };
  let info = await load();
  if (samples > 1 && !(info?.samples > 1) && !has('ss')) {
    console.log(
      'this page cannot average samples, so it is drawn at twice the size instead (the starter needs tier=high or film for samples)',
    );
    ss = 2;
    info = await load();
  }
  console.log(
    `chip: ${info?.chip}\nsamples in every frame: ${info?.samples ?? 1}\ndrawing ${frames} frames at ${width * ss}x${height * ss}, saved at ${width}x${height}`,
  );
  const enc = ffmpeg(
    [
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-vf',
      `scale=${width}:${height}:flags=lanczos:in_range=pc:${YUV},format=yuv420p10le`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '8',
      ...TAGS,
      master,
    ],
    'pipe',
  );
  enc.stdin.on('error', () => {});
  const t0 = Date.now();
  let last = t0;
  await page.run(`for (let i = 0; i < 3; i++) renderAt(${start})`); // let textures and shadows settle
  for (let i = 0; i < frames; i++) {
    const url = await page.run(
      `renderAt(${start + i / fps}); return document.querySelector('#view, canvas').toDataURL('image/jpeg', 0.98)`,
    );
    if (!enc.stdin.write(Buffer.from(url.split(',')[1], 'base64')))
      await Promise.race([new Promise((r) => enc.stdin.once('drain', r)), enc.done]);
    if (Date.now() - last > 10000) {
      last = Date.now();
      const each = (last - t0) / (i + 1);
      console.log(`${i + 1}/${frames} frames, about ${Math.round((each * (frames - i - 1)) / 1000)} s left`);
    }
  }
  enc.stdin.end();
  await enc.done;
  const said = page.errors.filter(Boolean).slice(0, 3);
  if (said.length) console.log('page messages:', said);
} finally {
  await page.close();
  server.close();
}

// Loop: the extra last second fades over the first one, so the end runs into the start with no jump.
const graph = loop
  ? [
      '-filter_complex',
      `[0:v]split[a][b];[a]trim=start=${fade},setpts=PTS-STARTPTS[body];[b]trim=end=${fade},setpts=PTS-STARTPTS[head];[body][head]xfade=transition=fade:duration=${fade}:offset=${seconds - fade}[v]`,
      '-map',
      '[v]',
    ]
  : ['-map', '0:v'];
const file = (end) => path.join(outDir, `${name}${end}`),
  common = ['-r', String(fps), '-an', '-movflags', '+faststart', ...TAGS];
// aq-mode 3 gives dark areas more data, which is where compression shows first
const jobs = [
  ffmpeg([
    '-i',
    master,
    ...graph,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-aq-mode',
    '3',
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
    '-g',
    String(fps * 2),
    ...common,
    file('.mp4'),
  ]).done,
];
if (!has('no-av1'))
  jobs.push(
    ffmpeg([
      '-i',
      master,
      ...graph,
      '-c:v',
      'libsvtav1',
      '-preset',
      '6',
      '-crf',
      String(crf + 4),
      '-pix_fmt',
      'yuv420p10le',
      // a little grain keeps dark skies free of blocks
      '-svtav1-params',
      'film-grain=8:film-grain-denoise=0',
      '-g',
      String(fps * 4),
      ...common,
      file('-av1.mp4'),
    ]).done.catch((e) => console.log('AV1 version skipped:', e.message.split('\n')[0])),
  );
await Promise.all(jobs);
fs.rmSync(master, { force: true });
await ffmpeg(['-i', file('.mp4'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', file('.webp')]).done;
for (const end of ['.mp4', '-av1.mp4', '.webp'])
  if (fs.existsSync(file(end))) console.log(`${file(end)}  ${(fs.statSync(file(end)).size / 1e6).toFixed(2)} MB`);
process.exit(0);
