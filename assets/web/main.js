// Reads plan.json (made by scripts/plan.py --json), builds the matching scene and picks quality for the chip that really runs it.
//   ?plan=plan.json  ?tier=low|high|film  ?ss=2 (supersampling)  ?still (no animation; a script calls renderAt)
import * as THREE from 'three';
import { detect, TIERS, setMood, lightScene, U, FX } from './lib/core.js';
import { SCENES, drifts } from './lib/scenes.js';
import { makeDrift } from './lib/particles.js';
import { makeFinish } from './lib/finish.js';
import { Walker, fixedClock, controls } from './lib/game.js';

const Q = new URLSearchParams(location.search),
  canvas = document.querySelector('#view');
const plan = await fetch(Q.get('plan') || 'plan.json').then((r) =>
  r.ok
    ? r.json()
    : Promise.reject(new Error('plan.json is missing. Make it with: python scripts/plan.py "what you want" --json assets/web/plan.json')),
);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const found = detect(renderer.getContext()),
  tier = Q.get('tier') || found.tier,
  T = { ...TIERS[tier], passes: Q.has('still') ? +Q.get('samples') || 1 : 1 }, // samples: how many pictures are averaged into one film frame
  shutter = 0.4 / (+Q.get('fps') || 30); // seconds the shutter stays open
renderer.setPixelRatio(Q.get('ss') ? +Q.get('ss') : Math.min(devicePixelRatio, T.ratio));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = tier === 'low' ? THREE.PCFSoftShadowMap : THREE.VSMShadowMap;
renderer.toneMapping = plan.look.exactColour ? THREE.NeutralToneMapping : THREE.AgXToneMapping;

U.live = !Q.has('still');
const mood = setMood(plan.look, tier, plan.subject),
  scene = new THREE.Scene();
renderer.toneMappingExposure = mood.exposure * (plan.look.exactColour ? 0.95 : 1.12);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.08, 900),
  made = await SCENES[plan.subject](scene, plan, mood, T, renderer);
camera.layers.enable(1); // small ornaments that puddle mirrors leave out
const sun = lightScene(scene, renderer, mood, T, made);
const d = 'drift' in made ? made.drift : drifts(plan, T);
if (d) {
  const p = makeDrift(d[0], Math.round(d[1]), plan.seed, made.box, mood);
  p.material.uniforms.uL.value = 0.25 + Math.min(1, mood.sun * 0.3 + mood.lamps * 0.4);
  scene.add(p);
  FX.driftingBits = (on) => (p.visible = on);
}
window.effects = FX;
const size = () => {
  const a = innerWidth / innerHeight;
  camera.aspect = a;
  camera.fov = a < 1 ? Math.min(64, made.fov * 1.25) : made.fov;
  camera.updateProjectionMatrix();
};
size();
camera.position.set(0, 1, 5);
const finish = T.post ? makeFinish(renderer, scene, camera, plan, mood, T, made.focus) : null;

/** Draw the exact moment t (seconds). The film and still scripts call this, so every frame can be repeated. */
window.renderAt = (t) => {
  const many = finish?.many,
    n = many?.count ?? 1,
    at = made.focus?.at;
  for (let i = 0; i < n; i++) {
    const s = many ? many.when(t, i, shutter) : t;
    U.uTime.value = s;
    made.update?.(s);
    if (many) camera.updateProjectionMatrix();
    made.camera(s, camera, camera.aspect);
    camera.updateMatrixWorld();
    if (many) {
      many.sun(sun, mood.dir, i);
      many.aim(camera, i, { focus: at ? Math.max(1, camera.position.distanceTo(at)) : 9 });
    }
    if (finish) finish.render(i === n - 1);
    else renderer.render(scene, camera);
  }
};
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  size();
  finish?.resize();
});
if (made.point && !Q.has('still'))
  addEventListener('pointermove', (e) => made.point((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, camera)); // particles part around the pointer
if (made.turn) {
  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons) made.turn(e.movementX * 0.008);
  });
} // drag to turn a product
/** Count the scene itself; the finish passes would otherwise hide it. */
function count() {
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, camera);
  const { triangles, calls } = renderer.info.render;
  renderer.info.autoReset = true;
  return { triangles, calls };
}
renderAt(0);
window.realInfo = {
  ...found,
  tier,
  subject: plan.subject,
  ...count(),
  size: [canvas.width, canvas.height],
  samples: finish?.many?.count ?? 1,
  effects: Object.keys(FX),
  ...scene.userData,
};
// ---------- games mode: "play": "walk" in the plan, or ?walk in the address ----------
let play = null;
if (made.walk && (plan.play === 'walk' || Q.has('walk'))) {
  const walker = new Walker(made.walk),
    clock = fixedClock(),
    eye = (mix) => {
      camera.position.set(...walker.view(mix));
      camera.rotation.set(walker.pitch, walker.yaw, 0, 'YXZ');
    };
  let time = 0;
  made.fov = 62;
  size();
  made.camera = () => eye(1);
  // look once in every direction while loading. Otherwise the first turn stops to build materials and send shapes to the chip
  // ?cold skips this, to see the difference
  if (!Q.has('cold')) {
    await renderer.compileAsync(scene, camera);
    for (let i = 0; i < 6; i++) {
      walker.yaw = (i * Math.PI) / 3;
      renderAt(0);
    }
  }
  walker.yaw = 0;
  if (!Q.has('cold')) renderAt(0);
  const input = controls(canvas, walker);
  play = (dt) => {
    const mix = clock(dt, (step) => {
      walker.step(step, input());
      time += step;
    });
    made.camera = () => eye(mix);
    renderAt(time);
  };
  window.realWalker = walker;
  if (!Q.has('still')) {
    const hint = Object.assign(document.createElement('div'), {
      textContent: matchMedia('(pointer: coarse)').matches
        ? 'Left thumb walks, right thumb looks.'
        : 'Click to look. W A S D to walk, Shift to run, Space to jump.',
    });
    hint.style.cssText =
      'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;background:#000a;color:#fff;font:16px/1.4 system-ui;pointer-events:none';
    document.body.append(hint);
    addEventListener('keydown', () => hint.remove(), { once: true });
    canvas.addEventListener('pointerdown', (e) => e.pointerType !== 'mouse' && hint.remove());
  }
}
window.realReady = true;
if (!Q.has('still')) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0,
    slow = 0,
    n = 0,
    ratio = renderer.getPixelRatio();
  renderer.setAnimationLoop((ms) => {
    const gap = ms - last;
    last = ms;
    const smaller = fit(gap); // before drawing: a new size wipes the canvas, and wiping it after drawing shows as a black flash
    if (play) play(Math.min(0.25, gap / 1000));
    else if (!still || smaller) renderAt(still ? 0 : ms / 1000);
  });
  /** Every 45 frames: if the device cannot keep up, draw a little smaller instead of stuttering. */
  function fit(gap) {
    if (gap > 250) return false;
    slow += gap;
    if (++n < 45) return false;
    const late = slow / n > 21 && ratio > 0.6 && !Q.has('ss');
    if (late) {
      ratio = Math.max(0.6, ratio * 0.85);
      renderer.setPixelRatio(ratio);
      renderer.setSize(innerWidth, innerHeight, false);
      finish?.resize();
    }
    slow = n = 0;
    return late;
  }
}
