# Water

A water scene is a set. Always: reflection, depth colour with bending, waves, ripples, a wet shore, floating things that float, and caustics when the sun shines in. A river adds a current with drifting things. A waterfall adds foam, spray, mist and waves spreading from its foot. [What each scene needs](scenes.md) says what it looks like when one is missing.

Order of importance: reflection, depth colour, shore, waves, then refraction and caustics.

1. **Reflection.** `F = 0.02 + 0.98 * (1 - N·V)^5`. Water mirrors at low angles and is clear when you look down. A pond with fish needs a camera 3 m up looking down, or you see only sky.
2. **Depth colour.** Red fades first: `exp(-path * vec3(.62, .26, .20))` per metre for clear lake water. Take the path length from the bed height along the view, not from a constant.
3. **Shore.** Blend to clear over the last 10 to 20 cm and add a thin moving line of foam broken up by noise. This also hides the edges of the ground mesh.
4. **Waves.** Three or four travelling waves plus fine noise. Work the slope out directly. Pond nearly flat, lake 1 to 3 cm, sea needs Gerstner or FFT. Fade fine ripples with distance.
5. **Bending.** Copy scene colour and depth before drawing water, then read them with an offset from the normal times the depth. Reject samples that are in front of the water, or leaves on the bank smear into it.
6. **Caustics.** Two moving layers, combined with `min`, added only to the sunlit bed and fading by about 2 m.

7. **Wet shore.** The ground 10 to 25 cm above the water is darker and shinier, with an uneven edge.

## Floating (buoyancy)
Read the same waves the surface uses under a grid of hull points, 5 along and 3 across. The mean height lifts the boat; the differences along and across give pitch and roll. So a long boat rides over short waves by itself. Deep-water waves have length `L = g T^2 / 2 pi`, about `1.56 T^2` metres. Choose times that divide the loop, such as 8, 4, 2.67, 2 and 1.6 s. Keep floor boards above the water line, or the lake shows inside the boat.

## Ripples from touching things (ripple simulation)
- Wave equation on a 512 grid over 40 m, one step per 1/60 s: `h = now + (now - before) * 0.992 + c * (sum of 4 neighbours - 4 * now)`. `c = (speed * dt / cell)^2`, about 0.1 for rings of 1.5 m/s. It must stay below 0.5.
- The grid follows the view in whole cells only. A part of a cell blurs every ring.
- Push it with the hull rim (by how fast the water rises there), fish near the top, and falling petals.
- The slope tilts the reflection. The curvature brightens the bed a little; too much makes fish glow.
- Fade out between 10 and 26 m. For film, or after a jump in time, start flat and let it settle for 5 s, so the same moment always looks the same.

## Current (flow map)
Solve it once from the real shoreline, no painting needed:
1. Mark wet cells from the ground height. Keep only those connected to the way out.
2. Let water in at the source and under a fall, out at the far end, and solve potential flow with banks that reflect.
3. Slow it down near the banks and add small eddies in the slack water.
4. Store speed x, speed z, foam age and distance to the bank in one picture, 256 x 512. Copy the values one or two cells onto dry land, or blending stops the current at the edge.

In the shader, move ripples and foam along it in two copies half a cycle apart, each fading out before it stretches. The cycle must divide the loop, for example 4 s in 8 s. Let leaves drift along the same map. Test: the speed across the bank should be near zero. The starter prints it: 0.008 m/s with 0.4 m/s in the middle.

Foam: follow the water back in time and ask how long ago it was under the fall.

## Spray and mist (water particles)
Work each path out in the vertex shader: `p = birth + v t - g t^2 / 2`. Three kinds: a crown of drops at the foot, drops torn off the sheet, and a few large soft clouds of mist. Lives divide the loop.
- Stretch drops along their speed. Never draw one thinner than a pixel; fade it instead, or it flickers.
- Drops 1 to 3 cm. Larger ones look like blobs.
- Quads turned along their speed can face away and vanish: draw both sides.
- Thin the mist out toward the water, or it ends in a hard line.
- Check from the real camera that nothing hides them.

Common faults:
- A thin bright line along the far shore: fade the reflection in over the last few pixels of depth.
- A black square or a ghost of the cloth: a helper pass, such as ambient occlusion, draws moved objects at their unmoved place. Leave them out of that pass.
- Bent edges look torn: move the lookup by the water depth, not by the depth of the thing behind each pixel.
- Milky water: reflection and body colour are both added at full strength. Mix them with F.
- Oil: waves too smooth or roughness exactly 0.
- Jelly: waves too slow for their length. Deep-water speed grows with the square root of wavelength.
- Puddles everywhere: they collect in low spots, on flat ground only, and have hard edges in the reflection but soft edges in darkness.
- Rain: small rings that grow and fade, not bouncing drops.

Sources: [boats on waves](https://www.gamedeveloper.com/programming/water-interaction-model-for-boats-in-video-games), [height-field water](https://matthias-research.github.io/pages/publications/hfFluid.pdf), [flow maps](https://catlikecoding.com/unity/tutorials/flow/texture-distortion/), [particles, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles), [wave models, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models), [caustics, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics), [refraction, GPU Gems 2](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-19-generic-refraction-simulation).
