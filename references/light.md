# Light

Choose one mood. Sun height, sun colour, sky, fog and exposure belong together, and mixing them is why scenes look assembled.

| Mood | Sun height | Sun | Notes |
|---|---|---|---|
| Golden | 5-15° | warm, strong | sun beside or behind the subject, long shadows, hazy distance |
| Day | 40-60° | near white | cool shadows from the blue sky |
| Overcast | none visible | weak | bright even sky, soft contact shadows do the work |
| Dusk | about 0-3° | weak, pink | sky lights the scene, lamps come on |
| Night | moon 30-45° | weak, blue | needs some moonlight on the front, or everything becomes a black shape |
| Studio | large soft panels | neutral | one strong key, one weak fill, bright edges |

The starter's values are in `assets/web/lib/core.js` (`MOODS`).

## Fill the shadows
- Outdoors: sky colour from above, ground colour from below. An environment map made from your own sky does both.
- Indoors: bounce decides the look. Bake it, or add a weak light coloured like the lit wall or floor.
- Film with time to spare: path trace or bake in Blender Cycles.
- Ambient occlusion darkens only the fill light. Radius 0.3 to 0.7 m outdoors, 0.15 to 0.25 for objects. If you see grey outlines, it is too strong.

## Shadows
- Sharp where they touch, soft further away. Keep the shadow area as small as the visible part, so the map has enough detail.
- Things that seem to float need a contact shadow, not a darker main shadow.
- Striped surfaces: raise normal bias a little. Shadows that start too far from the object: lower it.

## Lamps and lanterns
- Three parts: a surface that glows, a real light that falls off with distance, and a faint halo. Keep the glowing surface below full white, or its colour disappears.
- Two to four real lights are enough. Let the rest only glow. In Three.js with WebGL every extra light makes every material slower to start: on one test computer ten lights stopped a page from starting and four worked. Engines with clustered lighting handle more, but shadows stay expensive.
- Put one of those lights where it reaches the wall behind it.
- Colour about 2700 K for warm lamps. If the whole room turns orange, make the lamps paler.

## Air
- Fog takes the sky colour in that direction, warmer toward the sun, and thinner with height.
- Sunbeams need something that blocks the sun, and they should be barely noticed. In film, march through the shadow map. On weak devices use a few soft sprites.

## Blue hour
Not a dark sunset and not an early night. Give it its own sky and its own baked sky light:
- deep blue overhead, paler blue low down, and one warm band where the sun went, narrow in height and fading around the horizon
- no sun disc. When fading from sunset, let the disc go before the light changes direction, or the shadows swing round in view
- weak, soft, cool light from high up. Almost no shadow edges
- lamps carry the warmth. At least one in view, with its pool of light and its reflection

## Light through thin things
Add the light that comes from behind to what the material already shows: strongest when you look toward the lamp through the leaf, plus a little everywhere on the shaded side. Vary it by thickness: veins, ribs and folds stay darker. Do it for lamps too, not only for the sun, or leaves beside a lantern look like tin.

Sources: [blue hour](https://en.wikipedia.org/wiki/Blue_hour), [fog, Inigo Quilez](https://iquilezles.org/articles/fog/), [GTAO](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf), [PCSS, NVIDIA](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf), [contact shadows, Bend Studio](https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/), [light shafts, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process), [translucency, GDC](https://gdcvault.com/play/1014538/Approximating-Translucency-for-a-Fast), [sky model](https://diglib.eg.org/handle/10.1111/cgf14050).
