# What each kind of scene needs

Generated from `assets/scenes.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.

`plan.py` picks these by itself from the words in the request. Use this list by hand when the scene has more in it than the words said: find every type that is in the picture, and add up their lists.

| If the picture has | Always | Often |
|---|---|---|
| **Still water: lake, pond, pool** | Fresnel reflection, Refractive water, Gerstner and FFT waves, Caustics, Ripple simulation, Wetness and puddles, Buoyancy | Fish animation, Drifting particles, Complementary colour |
| **River or stream** | all of still water, plus Flow map, Drifting particles | Water particles, Fish animation |
| **Waterfall or fountain** | all of river or stream, plus Stepped cliff, Falling water, Water particles, Volumetric light | Triplanar mapping |
| **Sea and beach** | Fresnel reflection, Refractive water, Gerstner and FFT waves, Wetness and puddles, Buoyancy, Aerial perspective | Water particles, Caustics, Ripple simulation |
| **Boat or anything floating** | all of still water, plus Buoyancy, Ripple simulation, Contact shadows | Spine modeling, Cloth simulation, Lantern light, Water particles |
| **Forest, trees and grass** | Space colonization, with blossom, Instanced foliage and parts, Wind and plant animation, Subsurface scattering and translucency, Ambient occlusion, Aerial perspective | Volumetric light, Drifting particles, Spine modeling, Level of detail and impostors |
| **Flowers and blossom** | Subsurface scattering and translucency, Spine modeling, Wind and plant animation, Sheen, Ambient occlusion | Depth of field, Drifting particles, Detail normal blending (RNM) |
| **Cloth, curtains and soft interiors** | Sheen, Detail normal blending (RNM), Contact shadows, Ambient occlusion; Cloth simulation for curtain, curtains, drapes, veil; Anisotropic highlights for silk, satin, velvet, sutra | Subsurface scattering and translucency, Anisotropic highlights, Cloth simulation |
| **Paper and stationery** | Detail normal blending (RNM), Contact shadows, Soft shadows (PCSS), Surface imperfection | Subsurface scattering and translucency, Anisotropic highlights, Depth of field |
| **Desert and dunes** | Wind-built dunes, Drifting particles, Lens-blurred particles, Aerial perspective, Soft shadows (PCSS) | Volumetric light, Level of detail and impostors |
| **Snow and winter** | Snow cover, Drifting particles, Lens-blurred particles, Aerial perspective, Ambient occlusion | Subsurface scattering and translucency, Volumetric light, Lantern light |
| **Particles as the picture** | Particle flow field, Lens-blurred particles, Tone mapping, Level of detail and impostors | Volumetric light, Motion blur |
| **Glass and liquids** | Fresnel reflection, Absorption by thickness, Contact shadows, Surface imperfection | Depth of field, Thin-film iridescence, Caustics |
| **Metal** | Fresnel reflection, Global illumination, Geometric specular anti-aliasing, Curvature and edge wear; Anisotropic highlights for brushed, brass, steel, satin | Anisotropic highlights, Depth of field |
| **Stone, buildings and streets** | Triplanar mapping, Curvature and edge wear, Ambient occlusion, Surface imperfection | Decals, Stochastic / hex tiling, Wetness and puddles |
| **Lamps at night** | Lantern light, Subsurface scattering and translucency, Soft shadows (PCSS), Tone mapping | Volumetric light, Wetness and puddles |
| **Golden hour** | Light mood (golden hour, day, night), Soft shadows (PCSS), Aerial perspective, Complementary colour | Volumetric light, Subsurface scattering and translucency |
| **Blue hour** | Blue hour, Lantern light, Aerial perspective, Complementary colour | Wetness and puddles, Volumetric light |
| **Moonlight** | Light mood (golden hour, day, night), Global illumination, Soft shadows (PCSS), Tone mapping | Lantern light, Volumetric light |
| **Distant mountains** | Hydraulic erosion, Aerial perspective, Triplanar mapping | Volumetric light, Level of detail and impostors |

## What it looks like when one is missing

**Still water: lake, pond, pool**

- Fresnel reflection: flat blue paint; no sky or trees in it.
- Refractive water: a mirror with nothing underneath, or a bed that does not bend.
- Gerstner and FFT waves: a sheet of glass.
- Caustics: a dull, dead bed in shallow water.
- Ripple simulation: fish, petals and boats touch the water and nothing happens.
- Wetness and puddles: a dry line where water meets land.
- Buoyancy: floating things look nailed in place.

**River or stream**

- Flow map: a long lake; ripples slide over the banks.
- Drifting particles: nothing drifts by, so the current cannot be seen.

**Waterfall or fountain**

- Stepped cliff: a smooth wall gives the water nothing to break on.
- Falling water: one flat sheet with sliding noise; it reads as wood grain.
- Water particles: no foam or mist where it lands, so it stops like a cloth.
- Volumetric light: no wet air, so the fall looks close and small.
- Flow map: no foam trail and no waves spreading from the foot.

**Sea and beach**

- Fresnel reflection: one even blue from your feet to the horizon.
- Refractive water: no green in the thin wave tops and no sand seen through the shallows.
- Gerstner and FFT waves: a big lake; the sea needs FFT or many Gerstner waves, long ones slower to pass than short ones.
- Wetness and puddles: sand stays pale where waves just left.
- Aerial perspective: a hard line at the horizon.
- Water particles: breaking waves without white water.
- Buoyancy: boats slide through waves.

**Boat or anything floating**

- Buoyancy: it stands on the water like a toy on a table.
- Ripple simulation: no rings at the hull, so it looks pasted in.
- Contact shadows: no dark reflection or shade under the hull.

**Forest, trees and grass**

- Space colonization, with blossom: lollipop trees with no twigs.
- Instanced foliage and parts: a few plants on bare ground.
- Wind and plant animation: a photograph, or plastic plants.
- Subsurface scattering and translucency: dark, flat leaves when the sun is behind them.
- Ambient occlusion: crowns look hollow and grass floats.
- Aerial perspective: far trees as strong as near ones.

**Flowers and blossom**

- Subsurface scattering and translucency: paper cut-outs; petals should glow with light behind them and show veins.
- Spine modeling: stems stretch when they lean.
- Wind and plant animation: silk flowers in a shop.
- Sheen: petals look like plastic.
- Ambient occlusion: no depth between petals.

**Cloth, curtains and soft interiors**

- Sheen: painted board; cloth is lighter at its edges.
- Detail normal blending (RNM): no threads up close.
- Contact shadows: cushions and cups hover.
- Ambient occlusion: folds without depth.
- Cloth simulation: cloth moves as one stiff sheet.
- Anisotropic highlights: silk with round highlights looks like plastic.
- Subsurface scattering and translucency: thin curtains that block the light behind them.

**Paper and stationery**

- Detail normal blending (RNM): no fibres, so it reads as a plastic card.
- Contact shadows: sheets without thickness or a thin shadow between them.
- Soft shadows (PCSS): hard, cheap shadow.
- Surface imperfection: perfectly flat; real sheets curl a little at the corners.
- Anisotropic highlights: foil that looks like yellow paint.

**Desert and dunes**

- Wind-built dunes: round soft hills; real dunes have one gentle and one steep side.
- Drifting particles: no sand in the air, so there seems to be no wind.
- Lens-blurred particles: sand looks like white dots stuck on the lens.
- Aerial perspective: far dunes as sharp as near ones.
- Soft shadows (PCSS): no long shadows, so the dunes look flat.

**Snow and winter**

- Snow cover: white paint over everything, steep rock included.
- Drifting particles: nothing falls.
- Lens-blurred particles: hard white dots, all equally sharp.
- Aerial perspective: far slopes as strong as near ones.
- Ambient occlusion: no soft blue in hollows and footprints.

**Particles as the picture**

- Particle flow field: dots that slide in straight lines or jitter at random.
- Lens-blurred particles: flat round stickers with no depth.
- Tone mapping: colours burn out to white where particles overlap.
- Level of detail and impostors: a phone that gets hot; draw fewer particles there.

**Glass and liquids**

- Fresnel reflection: no bright edges, so it looks like a hole.
- Absorption by thickness: coloured plastic instead of liquid.
- Contact shadows: it floats above the table.
- Surface imperfection: computer-perfect; real glass has dust and fingerprints.

**Metal**

- Fresnel reflection: grey plastic.
- Global illumination: black metal; it needs something bright to mirror.
- Geometric specular anti-aliasing: glittering dots on edges.
- Curvature and edge wear: straight from the 3D program.
- Anisotropic highlights: brushed metal with round highlights.

**Stone, buildings and streets**

- Triplanar mapping: stretched pattern on steep sides.
- Curvature and edge wear: razor-sharp corners.
- Ambient occlusion: no dark in joints and under eaves.
- Surface imperfection: one even colour, no rain marks.

**Lamps at night**

- Lantern light: bright stickers that light nothing around them.
- Subsurface scattering and translucency: a lamp shade that does not glow.
- Soft shadows (PCSS): no pool of light, no shadows leading away from it.
- Tone mapping: lamps burn out to flat white or yellow.

**Golden hour**

- Light mood (golden hour, day, night): orange filter over a noon picture.
- Soft shadows (PCSS): no long soft shadows.
- Aerial perspective: clear cold air behind warm light.
- Complementary colour: everything orange; shadows must stay cool.

**Blue hour**

- Blue hour: a darkened day, or a night that came at once.
- Lantern light: cold and empty, no warm point to look at.
- Aerial perspective: far hills turn black and do not fade to blue.
- Complementary colour: blue on blue, no depth.

**Moonlight**

- Light mood (golden hour, day, night): wrong direction: shadows must point away from the moon.
- Global illumination: black shadows; the night sky still gives a weak blue light.
- Soft shadows (PCSS): no moon shadows.
- Tone mapping: grey night; keep blacks deep and colours weak.

**Distant mountains**

- Hydraulic erosion: smooth lumps with no valleys or ridges.
- Aerial perspective: cardboard cut-outs close behind the trees.
- Triplanar mapping: stretched rock on steep slopes.

## Check that each effect really shows

An effect can be in the code and still not reach the picture. Switch one off, compare with the full picture, and count changed pixels:

```
node scripts/effects.mjs assets/web out --gpu high --params "tier=high"
```

1. First draw the same moment twice. The two must differ by 0 %. If not, something uses the clock or random numbers, and the numbers below mean nothing.
2. Count water effects inside the water area only. Counted over the whole picture, a good effect in a small pond looks like nothing.
3. Never let the test share a picture or array with the real one. Clearing a shared copy blanks the real map, and the effect then looks broken.
4. Look at the still as well. The count says that something changed, not that it looks right.

Numbers from one finished river scene with a waterfall, over eight camera places, as a guide to size: water filled 25 to 38 % of the picture. Of the water, reflection changed 91 to 97 %, ripples 12 to 45 %, the current 12 to 71 % and fish 3 to 6 %. Spray changed about 3 % of the whole picture beside the fall. Close to 0 % means the effect is hidden, too weak or not connected.

Not measured: caustics and translucency on their own in that scene, and the time each effect costs. The cost column in [all techniques](techniques.md) is a rough rank. Time them on your own device before calling one cheap. One comparison, one run each: a finished waterfall view took 8.0 ms a frame with falling water and a stepped cliff, and 7.5 ms with a flat sheet, at 1920 x 1080 on an RTX 4070 laptop.
