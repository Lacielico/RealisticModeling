// Reads plan.json (made by scripts/plan.py --json), builds the matching scene and picks quality for the chip that really runs it.
//   ?plan=plan.json  ?tier=low|high|film  ?ss=2 (supersampling)  ?still (no animation; a script calls renderAt)
import * as THREE from 'three';
import { detect, TIERS, setMood, lightScene, U, FX } from './lib/core.js';
import { SCENES, drifts } from './lib/scenes.js';
import { makeDrift } from './lib/particles.js';
import { makeFinish } from './lib/finish.js';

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
  T = { ...TIERS[tier] };
renderer.setPixelRatio(Q.get('ss') ? +Q.get('ss') : Math.min(devicePixelRatio, T.ratio));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = tier === 'low' ? THREE.PCFSoftShadowMap : THREE.VSMShadowMap;
renderer.toneMapping = plan.look.exactColour ? THREE.NeutralToneMapping : THREE.AgXToneMapping;

U.live = !Q.has('still');
const mood = setMood(plan.look, tier),
  scene = new THREE.Scene();
renderer.toneMappingExposure = mood.exposure * (plan.look.exactColour ? 0.95 : 1.12);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.08, 900),
  made = await SCENES[plan.subject](scene, plan, mood, T, renderer);
lightScene(scene, renderer, mood, T, made);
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
  U.uTime.value = t;
  made.update?.(t);
  made.camera(t, camera, camera.aspect);
  camera.updateMatrixWorld();
  if (finish) finish.render();
  else renderer.render(scene, camera);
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
  effects: Object.keys(FX),
  ...scene.userData,
};
window.realReady = true;
if (!Q.has('still')) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0,
    slow = 0,
    n = 0,
    ratio = renderer.getPixelRatio();
  renderer.setAnimationLoop((ms) => {
    if (!still) renderAt(ms / 1000);
    // every second: if the device cannot keep up, draw a little smaller instead of stuttering
    const gap = ms - last;
    last = ms;
    if (gap > 250) return;
    slow += gap;
    if (++n < 45) return;
    if (slow / n > 21 && ratio > 0.6 && !Q.has('ss')) {
      ratio = Math.max(0.6, ratio * 0.85);
      renderer.setPixelRatio(ratio);
      renderer.setSize(innerWidth, innerHeight, false);
      finish?.resize();
    }
    slow = n = 0;
  });
}
