# How techniques work together

Generated from `assets/links.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file. `plan.py` prints the lines that matter for one request.

## Choose the road first

Ask whether people will see a rendered film or live drawing. It decides which techniques you can afford, so settle it before building.

| | Film or loop | Live web page | Game |
|---|---|---|---|
| Time for one frame | seconds | about 16 ms, often on a phone | 16 or 33 ms, shared with the game itself |
| Smooth edges | 12-16 averaged samples | 4x MSAA | upscaling from the engine, or MSAA |
| Soft shadows | one point on the sun per sample | filtered shadow picture | cascades, few lamps with shadows |
| Bounced light | baked, or path traced | baked, or sky plus ground colour | probes, or the engine's own system |
| Focus and motion blur | from the samples | focus only on products | off, or the player's choice |
| See-through layers | as many as needed | few, small | strict limit |
| Movement | depends only on the time, so it can loop | the same | fixed steps, depends on the player |
| Judge by | full-size stills, then the film | stills, plus speed on a weak chip | playing: slowest 1 in 100 frames, and can I see it? |

## Order of work

sizes and outlines, camera, light, materials, contact, air, movement, finish. In a game: moving and seeing with grey shapes first, then the same list, measuring after each step.

Framing beats detail: give every view one thing near, one subject and one far outline. An empty middle, such as open water, needs an island, a lamp or a hanging branch, not more ripples.

## What must come first

| First | Then | Why | For | Known from |
|---|---|---|---|---|
| Procedural modelling | PBR materials | materials cannot rescue wrong sizes and outlines | film, web, game | seen in a finished film |
| Light mood (golden hour, day, night) | PBR materials | a material is judged by the light on it; choose the light, then tune roughness | film, web, game | reasoned |
| Tone mapping | Colour management | grading before the brightness curve is fixed has to be done twice | film, web, game | reasoned |
| Stepped cliff | Falling water | water follows the ledges it hits; without them it is a curtain | film, web, game | tested here |
| Falling water | Water particles | spray starts where water hits, so the hits must exist | film, web, game | tested here |
| Ripple simulation | Buoyancy | a boat rides the same waves the water shows, or it floats on nothing | film, web, game | reasoned |
| Character collision and foot placement | Contact shadows | a contact shadow cannot repair feet that hover | game | reasoned |
| Impostors and level steps | World and texture streaming | simple far shapes hide that the detailed ones are still loading | game | source |
| Frame budget, fixed step, dynamic resolution | Temporal upscaling | if the processor is the limit, fewer pixels change nothing: measure first | game | reasoned |

## What makes something else stronger

| This | Strengthens | Why | For | Known from |
|---|---|---|---|---|
| Accumulated samples | Soft shadows (PCSS) | every sample uses another point on the sun, so edges soften with distance by themselves | film | tested here |
| Accumulated samples | Geometric specular anti-aliasing | single glittering pixels become steady highlights | film | seen in a finished film |
| Accumulated samples | Instanced foliage and parts | leaves and grass thinner than a pixel turn smooth instead of stepped | film | tested here |
| Accumulated samples | Motion blur | samples spread over 0.4 of a frame are real motion blur, also on water and leaves | film | seen in a finished film |
| Accumulated samples | Volumetric light | another dither per sample turns stripes into smooth beams | film | seen in a finished film |
| Light mood (golden hour, day, night) | Subsurface scattering and translucency | low sun behind leaves and petals is what makes them glow | film, web, game | reasoned |
| Light mood (golden hour, day, night) | Surface imperfection | light from the side shows small wear that light from the front hides | film, web, game | reasoned |
| Surface imperfection | Fresnel reflection | reflections show the uneven roughness; a perfect mirror looks fake | film, web, game | reasoned |
| Wetness and puddles | Lantern light | lamps double their effect when the ground mirrors them | film, web, game | reasoned |
| Aerial perspective | Hydraulic erosion | haze separates one ridge from the next, so the land reads as deep | film, web, game | reasoned |
| Complementary colour | Blue hour | warm lamps look warm because everything else is cool | film, web, game | seen in a finished film |
| Global illumination | Ambient occlusion | creases should lose only bounced light, so there must be some | film, web, game | reasoned |
| Absorption by thickness | Contact shadows | coloured light inside the shadow ties the glass to the table | film, web, game | reasoned |
| Blue-noise sampling | Volumetric light | fine even noise hides a low step count | film, web, game | source |
| Shader warm-up | Frame budget, fixed step, dynamic resolution | the average can be perfect while the first turn freezes | game, web | reasoned |
| Light and reflection probes | Character collision and foot placement | a figure lit by its room looks as if it stands in it | game | reasoned |
| Temporal upscaling | Global illumination | fewer pixels to light pays for better light | game | reasoned |

## What fights, and what to do

| This | Against | Why | For | Known from |
|---|---|---|---|---|
| Accumulated samples | Depth of field | with 16 samples a strong lens blur shows ghost copies: keep the lens near 0.0007, not 0.0024 | film | seen in a finished film |
| Accumulated samples | Temporal or multisample anti-aliasing | averaging already smooths; a second smoothing only blurs | film | reasoned |
| Accumulated samples | Blue-noise sampling | dither must change with every sample, or the pattern stays after averaging | film | seen in a finished film |
| Accumulated samples | Cinematic finish | sharpening before the average is lost and rings: bloom, tone mapping and grading run once, after it | film | seen in a finished film |
| Cinematic finish | Sheen | bloom on pale cloth, plaster or snow washes the whole picture out: raise the threshold above white | film, web, game | reasoned |
| Refractive water | Light mood (golden hour, day, night) | the mirrored sun burns a white hole: limit the mirror to about 3.0, 2.4, 1.85 and draw the glitter apart | film, web, game | seen in a finished film |
| Falling water | Lens-blurred particles | thirty see-through layers, each with its own pattern, average to grey: share the fine pattern, dark sheet first, white crests after | film, web, game | seen in a finished film |
| Complementary colour | Colour management | pulling colours together changes brand colours | film, web, game | reasoned |
| Depth of field | Gameplay readability | focus blur may hide exactly what the player looks at | game | reasoned |
| Motion blur | Gameplay readability | it smears the target during a fast turn | game | reasoned |
| Cinematic finish | Gameplay readability | vignette, grain and deep blacks hide things at the edge and in the dark | game | source |
| Aerial perspective | Gameplay readability | honest haze hides far enemies: thin it where the game is played | game | reasoned |
| Volumetric light | Gameplay readability | bright beams cover what stands behind them | game | reasoned |
| Drifting particles | Transparency budget | each big soft sprite paints its pixels again | web, game | source |
| Water particles | Transparency budget | mist in front of the camera is the slowest place to stand | web, game | reasoned |
| Temporal upscaling | Drifting particles | sparks and smoke have no motion data and leave trails | game | source |
| Temporal upscaling | Temporal or multisample anti-aliasing | both do the same job; use one | game | source |
| Shadow cascades | Instanced foliage and parts | every shadow picture draws the grass again: only the nearest one should | game | reasoned |
| Clustered (Forward+) lighting | Soft shadows (PCSS) | many lamps are cheap, many shadows are not | game | source |
| Occlusion and GPU culling | Wind and plant animation | waving leaves leave their box: make the box larger | web, game | reasoned |
| Light and reflection probes | Light mood (golden hour, day, night) | stored light is wrong once the sun moves | game | source |
| Impostors and level steps | Temporal upscaling | a dithered change between steps flickers with weak smoothing | game | reasoned |
| World and texture streaming | Character collision and foot placement | the ground to stand on must load before the ground to look at | game | reasoned |

"Tested here" was checked in the starter of this skill. "Seen in a finished film" was judged on full-size pictures of another project. "Source" is in the link of the technique. "Reasoned" is sensible but nobody tested it here.
