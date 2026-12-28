# Motion

Everything in a scene shares one wind and one clock.

- **Wind** is a slow gust travelling across the ground, plus quick flutter on thin parts. Bend by height squared so roots stay still, and lower the tip as it leans, or blades stretch. Each plant gets its own phase from its position.
- **Trees**: trunk barely, branches slowly, leaves quickly.
- **Cloth seen whole or flat** (backgrounds): moving folds are enough. Large ones travel slowly, small ones faster. Recompute normals after moving it.
- **Cloth held at a few points** (curtain, veil, flag): simulate it, see below.
- **Fish, tails, ropes**: bend them along a spine, see below. Each fish follows its own slow closed path at its own depth, and faces where it is going.
- **Petals, snow, dust**: few and small. A petal is 1 to 2 cm. Let them drift sideways and turn. Fade any that come close to the camera.
- **Rain**: thin streaks, almost invisible except against lights and dark areas. The wet ground tells the story.
- **Camera**: slow and slightly uneven, a few centimetres. Ease in and out. For backgrounds, sway instead of travelling.

## Bending along a spine
Moving points sideways shears a body: it gets thinner and leans. Instead treat the length axis as a curve. For the point at distance `s` from the head, take the sideways offset `x(s)` and its slope `k = dx/ds`, then turn the whole slice by that slope: `x' = x(s) + px * q`, `z' = z - px * k * q`, with `q = 1 / sqrt(1 + k^2)`. Turn normals the same way. Let the swing grow with `s^2`, so the head stays calm and the tail works.
Stems and grass: when the tip leans by `d`, lower it to `sqrt(h^2 - d^2)`, so the stem keeps its length.

## Simulated cloth, played back
1. A grid of 13 x 17 points, joined to neighbours, diagonals and next-but-one points. Rest lengths 1 % longer than the cloth, so it hangs loosely.
2. Each 1/64 s: keep 98.5 % of the movement, add weight and wind, then correct the lengths 7 times. Wind pushes on the face, by the normal, minus the cloth's own speed.
3. Pin the top row to the rail and pull one row together at the tie.
4. Run three 8 s cycles with gusts that repeat every 8 s. Save 64 frames of the last one as a 3D texture of offsets, and spread the small gap at the end over the last quarter.
5. Play it in the vertex shader on a finer mesh that has its own pleats. Get normals from the slope of the offsets.
It costs almost nothing while playing. Leave it out of helper passes that ignore the offsets.

## Particles
Particles look fake when they are flat round stickers, all equally sharp, sliding in straight lines or shaking at random.
- **Give each a size in metres** and blur it by its distance from the focus. The blurred disc is larger and must be fainter by the same area: light times (real radius / drawn radius) squared. Never draw one thinner than a pixel; fade it instead.
- **Move them with swirling air**: take the curl of a noise field, not the noise itself. They then flow around each other and never bunch up.
- **Many small, few large.** Raise a random number to the 6th or 7th power for the size.
- **Give the cloud a shape** (veil, wave, globe, galaxy) with loose dust around it, and one side lit warmer than the other. Even noise over the whole page looks like static.
- Dust lights up strongly toward the sun. Snow falls about 1 m a second, sand runs low over the ground, embers rise, fireflies blink slowly.
- Adding light works on a dark page. On a white page use darker particles that cover instead.
- Keep the middle calm where text goes, and let the pointer push particles only a little.

`lib/particles.js`: `makeDrift(kind, count, seed, box, mood)` for petals, dust, gold, sand, snow, rain, fireflies and embers in any scene; `makeField(shape, count, seed, {colors, light})` for a whole page.

Make every frame depend only on the time: `renderAt(t)`. Frames can then be drawn in any order, repeated, and rendered to film. Avoid adding up small steps, and avoid `Math.random()` while running. Games are different: they follow the player, so they add up fixed steps ([games](games.md)).

**Loops**: give every sine a whole number of turns in the loop, move noise on a circle, and let anything that travels fade in and out within its life. Test it: draw second 0 and second 8 and count changed pixels. In the starter, particles, dunes, snow and forests repeat exactly; simulated water does not. For the rest: Render one extra second and dissolve it into the first one (`film.mjs --loop`). Eight seconds or more hides the repeat. Do not play a clip backwards: rain, petals and water give it away.

Respect the visitor's reduced-motion setting: show the still picture.

**Motion blur** for film: average 8 to 16 moments within half the frame time. Slow scenes do not need it.

Sources: [fish spines in ABZU](https://gdcvault.com/play/1024409/Creating-the-Art-of-ABZU), [cloth by Verlet steps](https://www.cs.cmu.edu/afs/cs/academic/class/15462-s13/www/lec_slides/Jakobsen.pdf), [vegetation animation, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
