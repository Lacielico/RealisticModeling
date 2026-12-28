# Materials

## Safe ranges
| Surface | Base colour (sRGB, 0-255) | Roughness | Metal |
|---|---|---|---|
| Charcoal, soil | 40-70 | 0.85-1 | 0 |
| Stone, concrete | 110-170 | 0.7-0.95 | 0 |
| Wood, oiled | 80-150 | 0.4-0.6 | 0 |
| Paint, plaster | up to 235 | 0.5-0.9 | 0 |
| Leaves | green 70-130, never pure | 0.45-0.65 | 0 |
| Fresh snow | 235-245 | 0.6-0.8 | 0 |
| Metals | 170-250, tinted for gold and copper | 0.15-0.45 | 1 |

These are working ranges. Real things are never pure black or pure white, and light bouncing between such surfaces looks wrong. Metalness is 0 or 1; values between belong where dirt or rust thins out.

## Flaws, the step most often skipped
- Vary roughness at three sizes: hand (smudges), finger (wear), grain. Reflections should change as the camera moves.
- Dirt gathers in creases and under edges. Wear sits on raised edges and where hands go. Amount follows the age in the plan: 0.1 new, 0.4 used, 0.8 old.
- Work patterns out in 3D from the position in metres. They do not stretch, and they do not repeat.
- Fade each noise layer out before it gets smaller than a pixel, and turn the lost bumps into roughness. This stops shimmer.
- If noise comes from a texture, blend the neighbours in the shader. Many chips blend in only 256 steps, and bumps made from it show as little stairs.

## Special surfaces
- **Clearcoat**: a glossy layer over a rough one. Lacquer, car paint, glazed cups.
- **Sheen**: velvet, wool, satin. Keep the sheen colour near the cloth colour, or it goes grey.
- **Anisotropy**: satin and brushed metal. The highlight stretches across the threads.
- **Thin film**: pearl, bubbles, oil. 0.2 to 0.5 is plenty.
- **Light passing through**: leaves, petals, paper, wax. Without it, plants look like plastic.
- **Cloth folds**: round on top, tight in the valley, darker inside. A plain sine wave looks like rubber.
- **Glass**: needs something to reflect. Add large soft light panels around it and a darker surround.
- **Liquid in glass**: leave a small gap to the glass, and darken it toward the edge, where the light path is longer.

## Liquid and thick glass
Orange paint is not perfume. Bend the view where it enters, follow it to the far side of the liquid, and remove colour for every centimetre it travels. Thin parts become pale and thick parts deep. Let it bounce 3 or 4 times where it meets the wall at a flat angle; that gives the bright and dark lines at the bottom.
Against a dark wall the liquid turns black, as in real life. Photographers put a light card behind the bottle: do the same. Coloured light also lands inside the shadow.

## Snow
Snow lies where the ground is less steep than about 40 degrees; above that show rock. Wind packs it into low ridges, and a few crystals flash. At night the sky must stay darker than the snow. Roofs carry a thick lid with a soft edge, not white paint.

## Wet
Porous colour gets darker and richer, roughness drops to about 0.2, puddles lie flat in low places and mirror. Metal and glazed things barely change colour.

## Textures from words
`python scripts/texture.py "wet cobblestone" --size 2048 --out out/cobble` makes colour, normal (OpenGL, green up), roughness, height, ambient occlusion, metalness and a packed ORM map, all seamless, and a lit preview. Colour is sRGB; load every other map as plain data. For Unreal and other DirectX engines add `--directx`, which flips the green channel of the normal map. `--check <folder>` tests any set for seams.

From photos or scans: remove the light that is baked in first, or the object keeps its own fixed sun.

To hide repetition on large areas: hex tiling, a large soft colour change, decals, or the 3D patterns above. Parallax gives bricks depth up close, but the outline stays flat. Use real geometry in film.

## Stretched shine
Silk, satin, velvet, brushed metal and hair do not have round highlights. The highlight is a band across the threads or brush lines. Set `anisotropy` 0.4 to 0.8 and turn it with `anisotropyRotation`, or with tangents that follow the cloth. When cloth moves, move the tangents too. Round discs, such as pan bottoms and records, need the direction to run around the centre.

Sources: [Filament](https://google.github.io/filament/Filament.html), [Disney principled notes](https://media.disneyanimation.com/uploads/production/publication_asset/48/asset/s2012_pbs_disney_brdf_notes_v3.pdf), [hex tiling, Mikkelsen](https://jcgt.org/published/0011/03/05/), [wet surfaces, Lagarde](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/), [thin film, Belcour and Barla](https://belcour.github.io/blog/research/publication/2017/05/01/brdf-thin-film.html), [reaction-diffusion, Karl Sims](https://karlsims.com/rd.html), [specular anti-aliasing](https://www.jcgt.org/published/0010/02/02/).
