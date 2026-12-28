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

Make every frame depend only on the time: `renderAt(t)`. Frames can then be drawn in any order, repeated, and rendered to film. Avoid adding up small steps, and avoid `Math.random()` while running.

**Loops**: camera paths can repeat exactly, but wind and water rarely do. Render one extra second and dissolve it into the first one (`film.mjs --loop`). Eight seconds or more hides the repeat. Do not play a clip backwards: rain, petals and water give it away.

Respect the visitor's reduced-motion setting: show the still picture.

**Motion blur** for film: average 8 to 16 moments within half the frame time. Slow scenes do not need it.

Sources: [fish spines in ABZU](https://gdcvault.com/play/1024409/Creating-the-Art-of-ABZU), [cloth by Verlet steps](https://www.cs.cmu.edu/afs/cs/academic/class/15462-s13/www/lec_slides/Jakobsen.pdf), [vegetation animation, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
