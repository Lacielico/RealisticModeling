# Web and video

## Which graphics chip is really used?
Many laptops have two chips, and browsers often pick the weak one even when the page asks for the strong one. A page that is smooth for you can stutter for them. `capture.mjs` prints the chip name and `--gpu low` tests the weak one. Never call something fast before testing there.

## Live 3D
- Starting limits are in the plan. Measure, then adjust.
- Measure what is slow first ([games](games.md) says how). On weak graphics chips the usual order of savings is: fewer pixels (pixel ratio), fewer lights, smaller shadow map, fewer full-screen effects, fewer draw calls, fewer triangles.
- Shaders take time to start, above all in Chrome on Windows: noise written as many hash calls is slow there, noise from a small 3D texture starts quickly. Fewer different materials also help.
- The starter lowers its resolution by itself when frames take too long.
- Pause when the tab or the section is not visible. Free textures and geometry when leaving.
- Show the first picture at once and fade the live scene in over it.

## Video
```
node scripts/film.mjs assets/web out --seconds 8 --size 1920x1080 --samples 12 --loop --params "plan=plan.json"
```
- 12 pictures are averaged into every frame ([finish](finish.md)). Use `--quick` for a first look and check the movement and framing there.
- Decide early whether people will see this film or a live page. Only the film can afford these samples.
- Colour: convert with bt709, label it bt709, limited range. A missing label is the usual cause of a washed-out film. Test with `check_image.py compare`, using a still from the same moment and tier.
- Sizes to offer: 1920 wide for computers, 1280 for phones, and a tall version drawn as tall. Cropping a wide film loses the subject.

Playing a background:
```html
<video autoplay muted loop playsinline poster="film.webp">
  <source src="film-av1.mp4" type='video/mp4; codecs="av01.0.08M.10"'>
  <source src="film.mp4" type="video/mp4">
</video>
```
`muted` and `playsinline` are needed for autoplay on phones. Set width and height so the page does not jump. Match text colour to the darkest or calmest side, or add a soft gradient behind the text.

For film that follows scrolling, put a key frame every few frames (`-g 6`), or use a sequence of pictures.

## Film with live parts
Render the film from the same camera, and draw the live part with the same light and tone mapping. Compare both in one screenshot: people notice a colour mismatch at once.

## What the starter does and does not do
It does: particle pages (veil, wave, globe, galaxy) that react to the pointer, dunes, snowy villages, coloured liquid, model files (`"model": "file.glb"` in plan.json), eroded land, grown trees, grammar buildings, instanced grass and rocks, 3D-pattern materials with wear and wetness, sky light, VSM shadows, GTAO, screen-space sunbeams, averaged film samples with motion and lens blur, a walkable game mode, mirrored water with depth colour, bending (strong cards), caustics, simulated ripples, a solved river current, a waterfall that breaks on a stepped cliff, with drops, spray and mist, a floating boat, drifting leaves, wet shores, puddles with rain rings, wind, fish that bend along a spine, simulated curtains, blue hour, a complementary grade, petals, snow and rain, cloth, bloom, AgX or Neutral tone mapping, grade and grain. On weak devices it leaves out the full-screen effects.

It does not: open sea with breaking waves, paper or stationery models, PCSS shadows, path tracing, marched volumetric light, FFT waves, parallax, hex tiling, decals, temporal anti-aliasing, live motion blur, clustered lamps, light probes, world streaming or wave function collapse. The plan may still suggest them. `lib/samples.js` averages film samples. `lib/game.js` holds walking and fixed steps. `lib/particles.js` holds dust, snow, sand and particle pages. `lib/falls.js` holds the cliff and the falling water. `lib/life.js` holds the physics: `swell`, `afloat`, `Ripples`, `solveFlow`, `makeFloaters`, `makeSpray`, `hangCloth`, `makeBoat`. Each works on its own in any Three.js project.

Add the ones the picture needs, or make that part in Blender. Many never come up.

Sources: [three.js manual](https://threejs.org/manual/), [forest impostors](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735).
