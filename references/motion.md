# Motion

Everything in a scene shares one wind and one clock.

- **Wind** is a slow gust travelling across the ground, plus quick flutter on thin parts. Bend by height squared so roots stay still, and lower the tip as it leans, or blades stretch. Each plant gets its own phase from its position.
- **Trees**: trunk barely, branches slowly, leaves quickly.
- **Cloth**: large folds travel slowly, small ones faster. Recompute normals after moving it.
- **Fish**: a wave from head to tail that grows toward the tail, faster when turning. Each fish follows its own slow closed path at its own depth, and faces where it is going.
- **Petals, snow, dust**: few and small. A petal is 1 to 2 cm. Let them drift sideways and turn. Fade any that come close to the camera.
- **Rain**: thin streaks, almost invisible except against lights and dark areas. The wet ground tells the story.
- **Camera**: slow and slightly uneven, a few centimetres. Ease in and out. For backgrounds, sway instead of travelling.

Make every frame depend only on the time: `renderAt(t)`. Frames can then be drawn in any order, repeated, and rendered to film. Avoid adding up small steps, and avoid `Math.random()` while running.

**Loops**: camera paths can repeat exactly, but wind and water rarely do. Render one extra second and dissolve it into the first one (`film.mjs --loop`). Eight seconds or more hides the repeat. Do not play a clip backwards: rain, petals and water give it away.

Respect the visitor's reduced-motion setting: show the still picture.

**Motion blur** for film: average 8 to 16 moments within half the frame time. Slow scenes do not need it.

Sources: [vegetation animation, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
