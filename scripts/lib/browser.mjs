// Starts a private headless Chrome and a small file server. No npm packages needed (Node 22 or later).
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

export function findChrome() {
  const list = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const hit = list.find((p) => p && fs.existsSync(p));
  if (hit) return hit;
  throw new Error('Chrome was not found. Set CHROME_PATH to its location.');
}
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
};
/** Serve one folder to this computer only. */
export function serve(dir) {
  const root = path.resolve(dir),
    s = http.createServer((q, r) => {
      let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
      if (f !== root && !f.startsWith(root + path.sep)) {
        r.writeHead(403);
        return r.end();
      }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() })));
}
/** A web address stays as it is; a folder gets its own small server. */
export async function site(target) {
  return /^https?:/.test(target) ? { url: target, close() {} } : serve(target);
}
export const withParams = (url, extra) => {
  const u = new URL(url);
  for (const [k, v] of new URLSearchParams(extra)) u.searchParams.set(k, v);
  return u.href;
};

export async function openPage({ width, height, dpr = 1, gpu = 'low', mobile = false }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'realistic-')),
    c = spawn(
      findChrome(),
      [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${dir}`,
        '--no-first-run',
        '--enable-gpu',
        '--ignore-gpu-blocklist',
        gpu === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu',
        '--autoplay-policy=no-user-gesture-required',
        `--window-size=${width},${height}`,
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)),
    pf = path.join(dir, 'DevToolsActivePort');
  let tab;
  for (let i = 0; i < 120 && !tab; i++) {
    await nap(250);
    try {
      const port = fs.readFileSync(pf, 'utf8').split('\n')[0];
      tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    } catch {}
  }
  if (!tab) {
    c.kill();
    throw new Error('Chrome did not start');
  }
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const wait = new Map(),
    errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      wait.get(d.id)?.(d);
      wait.delete(d.id);
    } else if (d.method === 'Runtime.exceptionThrown')
      errors.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 900));
    else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type))
      errors.push(brief(d.params.args.map((a) => a.value ?? a.description ?? '').join(' ')));
  };
  // shader logs are huge: keep the lines that say what is wrong, and drop harmless compiler notes
  function brief(t) {
    const bad = t.split('\n').filter((l) => /^\s*(ERROR|FRAGMENT|VERTEX)|error X/.test(l));
    return bad.length ? 'Shader Error: ' + bad.slice(0, 6).join(' | ').slice(0, 900) : /Program Info Log/.test(t) ? '' : t.slice(0, 600);
  }
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      wait.set(++id, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (code) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 600));
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  return {
    send,
    run,
    errors,
    nap,
    async go(url, seconds = 60) {
      await send('Page.navigate', { url });
      const end = Date.now() + seconds * 1000;
      for (let i = 0; Date.now() < end; i++) {
        await nap(200);
        const s = await run('return window.realReady ? "ready" : document.readyState').catch(() => '');
        if (s === 'ready') return true;
        if (s === 'complete' && i > 25 && !(await run('return !!window.renderAt || !!document.querySelector("script[type=module]")')))
          return false;
        if (errors.some((e) => /Error/.test(e)) && i > 10) return false;
      }
      errors.push(`Error: the scene was not ready after ${seconds} s`);
      return false;
    },
    async shot(file, quality = 92) {
      const s = await send('Page.captureScreenshot', {
        format: file.endsWith('.png') ? 'png' : 'jpeg',
        ...(file.endsWith('.png') ? {} : { quality }),
      });
      fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
    },
    // the private profile folder made above is this script's own and is removed again
    async close() {
      await send('Browser.close').catch(() => {});
      ws.close();
      await nap(600);
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {}
    },
  };
}
export const hasFfmpeg = () => {
  try {
    execSync('ffmpeg -version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
