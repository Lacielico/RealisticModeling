# All techniques

Generated from `assets/techniques.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.

Cost per frame when live: 0 free or baked, 1 light, 2 medium, 3 heavy. These are rough ranks for budgeting, not measurements.

## Shapes

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Procedural modelling** | Builds shapes from numbers and seeds, so you can change them without remodelling. | Anything with many similar but not identical parts. | 0 | one seed, merged meshes | 5+ seeds per part | 5+ seeds, finer mesh | [link](https://peterwonka.net/Publications/pdfs/2006.SG.Mueller.ProceduralModelingOfBuildings.final.pdf) |
| **Hydraulic erosion** | Runs simulated raindrops over the ground so ridges, gullies and deposits form. | Hills, mountains, river banks. Skip for flat or indoor scenes. | 0 | bake 256 grid, 40k drops | bake 512 grid, 150k drops | bake 1024 grid, 400k drops | [link](https://github.com/SebLague/Hydraulic-Erosion) |
| **Stepped cliff** | A wall described by how far it stands out at each height: broken ledges, two sizes of cracked blocks, fine noise. Openness to the sky is saved in the mesh for dark cracks. | Behind every waterfall, and for rock walls, quarries, canyons and sea cliffs seen closer than about 60 m. | 1 | half the mesh | 14 cm grid, openness baked in | 7 cm grid | [link](https://iquilezles.org/articles/voronoilines/) |
| **Wind-built dunes** | A long gentle slope facing the wind and a steep side at about 33 degrees, ripples on the flat parts, sand blowing over the crests. | Deserts, and beaches with dunes. | 1 | 260 x 260 points, close together near the camera | 560 x 560 points | 560 x 560 points | [link](https://en.wikipedia.org/wiki/Dune) |
| **Instanced foliage and parts** | Draws one mesh many times with different place, size and tint. | Grass, leaves, stones, columns: anything repeated over about 50 times. | 1 | 4k blades, 1 draw call per part | 40k blades | 150k blades | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) |
| **Space colonization, with blossom** | Branches grow toward open space, then twigs carry leaves or flowers. | Trees, vines, coral, roots, lightning. | 0 | 300 points, 1 tree shape | 700 points, 3 tree shapes | 1200 points, 5 tree shapes | [link](http://algorithmicbotany.org/papers/colonization.egwnp2007.html) |
| **Shape grammar** | Splits a block into floors, bays, windows and trim, so proportions stay believable. | Houses, temples, towers, streets, shelves. | 0 | merge trim, instance columns | full trim | full trim and bevels | [link](https://peterwonka.net/Publications/pdfs/2006.SG.Mueller.ProceduralModelingOfBuildings.final.pdf) |
| **Wave function collapse** | Places tiles so neighbours always match, giving endless valid layouts. | Towns, paving, dungeons, patterned floors. Not for organic shapes. | 0 | bake 32x32 tiles | bake 64x64 tiles | any size | [link](https://github.com/mxgmn/WaveFunctionCollapse) |

## Materials

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Snow cover** | Snow lies on level ground, bare rock shows where it is too steep, wind packs it into low ridges, and a few crystals flash. | Every winter scene. | 1 | same | same | same | [link](https://en.wikipedia.org/wiki/Sastruga) |
| **PBR materials** | Base colour, roughness, metalness and normals in physically sensible ranges. | Always. | 1 | 512-1024 px maps | 2048 px maps | 4096 px maps | [link](https://google.github.io/filament/Filament.html) |
| **Surface imperfection** | Varies roughness and colour at three sizes: hand, finger and grain. | Always. Perfect surfaces are the main reason 3D looks fake. | 1 | roughness varies by 0.10 | 0.15 plus dust and smudges | 0.15-0.25 plus dust and smudges | [link](https://media.disneyanimation.com/uploads/production/publication_asset/48/asset/s2012_pbs_disney_brdf_notes_v3.pdf) |
| **Curvature and edge wear** | Lightens raised edges and darkens creases, as handling and dust do. | Old, used, outdoor or handmade things. Skip for brand new products. | 0 | bake into colour and roughness | bake, amount 0.3-0.6 | bake, amount 0.3-0.6 | [link](https://media.disneyanimation.com/uploads/production/publication_asset/48/asset/s2012_pbs_disney_brdf_notes_v3.pdf) |
| **Stochastic / hex tiling** | Breaks a repeating texture into shuffled, blended patches. | Large ground, walls or water seen from far away. | 2 | skip; vary colour with big soft noise | 3 samples per map | 3 samples per map | [link](https://jcgt.org/published/0011/03/05/) |
| **Triplanar mapping** | Projects a texture from three sides, so cliffs and rocks need no unwrapping. | Terrain, rocks, sculpted shapes without UVs. | 2 | skip on flat ground, use top projection | 3 projections, sharpness 4-8 | 3 projections, sharpness 4-8 | [link](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu) |
| **Detail normal blending (RNM)** | Adds a second fine normal map without flattening the first. | The camera gets within about 1 m of a surface. | 1 | skip | detail repeats 8-12 times faster | detail repeats 8-12 times faster | [link](https://blog.selfshadow.com/publications/blending-in-detail/) |
| **Parallax occlusion mapping** | Makes bricks and stones look raised without extra geometry. Outlines stay flat. | Close brick, cobble or bark seen at an angle. | 3 | skip, keep the normal map | 16-32 steps, depth 0.02-0.05 | use real displaced geometry | [link](https://learnopengl.com/Advanced-Lighting/Parallax-Mapping) |
| **Clearcoat** | Adds a thin glossy layer over a rougher one. | Car paint, lacquered wood, phones, wet leaves, ceramics. | 2 | only on the main object | strength 1, roughness 0.03-0.1 | strength 1, roughness 0.03-0.1 | [link](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) |
| **Sheen** | Adds the pale rim that velvet, satin and wool show at grazing angles. | Fabric, petals, peach skin, dust. | 2 | only on the main cloth | sheen 0.5-1, roughness 0.3-0.6 | sheen 0.5-1, roughness 0.3-0.6 | [link](https://google.github.io/filament/Filament.html) |
| **Anisotropic highlights** | Stretches highlights across brush lines or along threads. | Brushed metal, silk, satin, velvet, hair, vinyl records. | 2 | strength 0.3-0.5, on the main object only | strength 0.4-0.8 | strength 0.4-0.8 | [link](https://google.github.io/filament/Filament.html) |
| **Thin-film iridescence** | Shifts colour with angle, as a very thin layer does. | Bubbles, pearl, oil, beetle shells, coated lenses. A little goes far. | 2 | skip or use a small gradient | strength 0.2-0.5, 100-400 nm | strength 0.2-0.5, 100-400 nm | [link](https://belcour.github.io/blog/research/publication/2017/05/01/brdf-thin-film.html) |
| **Wetness and puddles** | Darkens porous colour, lowers roughness, and fills low spots with flat water. | Rain, shores, morning dew, washed streets. | 1 | wet look only | wet look, puddles, ripples | wet look, puddles, ripples, drips | [link](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/) |
| **Decals** | Lays one-off marks over a repeating surface. | Walls and roads that look too uniform. | 1 | 5-10, bake if static | 20-60 | as many as needed | [link](https://threejs.org/docs/pages/DecalGeometry.html) |
| **Reaction-diffusion** | Grows spots, stripes, coral and lichen from two simulated chemicals. | Animal skin, lichen, coral, aged glaze. | 0 | bake to a texture | bake to a texture | bake, or animate the growth | [link](https://karlsims.com/rd.html) |
| **Photogrammetry clean-up** | Removes baked sunlight, rebuilds a light mesh and bakes detail back in. | The user has scans or photos of the real thing. | 0 | 5-20k triangles | 50-200k triangles | full detail | [link](https://sketchfab.com/blogs/community/unity-photogrammetry-de-lighting-workflow) |
| **Absorption by thickness** | Bends the view inside the liquid and removes colour with every centimetre, so thin parts are pale and thick parts are deep. | Perfume, drinks, honey, coloured glass, gemstones. | 1 | same, 4 bounces of arithmetic | same | same | [link](https://en.wikipedia.org/wiki/Beer%E2%80%93Lambert_law) |

## Light

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Subsurface scattering and translucency** | Lets sun and lamp light pass through leaves, petals, wax, paper and thin cloth. Veins and folds are thicker, so they stay darker. | Anything thin or waxy with light behind it. | 1 | wrap light plus back light | back light with thickness and veins, from sun and lamps | back light with thickness and veins, from sun and lamps | [link](https://gdcvault.com/play/1014538/Approximating-Translucency-for-a-Fast) |
| **Light mood (golden hour, day, night)** | Sets sun height, colour and sky together, so shadows and air agree. | Always choose one mood, even for products. | 0 | baked sky light | baked sky light | baked sky light | [link](https://diglib.eg.org/handle/10.1111/cgf14050) |
| **Blue hour** | Its own sky between sunset and night: deep blue all over, one warm band low where the sun went, no sun disc. Lamps carry the warmth. | Evening scenes with lamps, city, water, weddings, calm mood. | 0 | own sky colours and baked sky light | own sky colours and baked sky light | own sky colours and baked sky light | [link](https://en.wikipedia.org/wiki/Blue_hour) |
| **Global illumination** | Fills shadows with colour from nearby surfaces. | Always in some form. Most important indoors. | 1 | baked, or sky plus ground bounce | baked light, or probes | path traced or baked | [link](https://google.github.io/filament/Filament.html) |
| **Ambient occlusion** | Darkens creases and places where things touch. | Always. Bake it for weak devices. | 2 | baked in vertices or texture | GTAO, radius 0.3-0.6 m | GTAO, more samples | [link](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf) |
| **Soft shadows (PCSS)** | Keeps shadows sharp at the contact and soft far away. | Sunlit scenes and products. | 2 | 1024 map, plain soft filter | 2048-4096 map, 16-32 samples | 4096 map, 32+ samples | [link](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf) |
| **Contact shadows** | Adds the thin dark line where an object touches a surface. | Products, furniture, grass, or anything that seems to float. | 1 | one baked blurred blob | short screen-space ray, 8-16 steps | screen-space ray, 32 steps | [link](https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/) |
| **Fresnel reflection** | Raises reflection at grazing angles. | Always. Already part of PBR; write it yourself in custom water or glass. | 0 | built in | built in | built in | [link](https://google.github.io/filament/Filament.html) |
| **Volumetric light** | Makes beams visible in mist, dust or smoke. | Low sun, windows, forests, stage light. Keep it faint. | 2 | soft sprite or baked beams | 24-48 steps at half size | 64+ steps | [link](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process) |
| **Aerial perspective** | Shifts distance toward the sky colour, warmer near the sun. | Every outdoor scene deeper than about 50 m. | 0 | height fog in the material | height fog plus sun tint | height fog plus sun tint | [link](https://iquilezles.org/articles/fog/) |
| **Lantern light** | Glowing paper or glass plus a real light, a falloff pool and a faint halo. | Evening, night, restaurants, festivals. | 2 | 2 real lights, the rest only glow | 6-12 real lights | all real lights | [link](https://google.github.io/filament/Filament.html) |

## Water

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Refractive water** | Bends and tints what lies below, by real depth, and mirrors at low angles. | Ponds, rivers, pools, glasses. | 3 | depth tint and sky reflection only | refraction plus planar reflection at half size | both at full size | [link](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-19-generic-refraction-simulation) |
| **Gerstner and FFT waves** | Rounds troughs and sharpens crests. A sum of waves for lakes, FFT for open sea. | Any moving water larger than a pond. | 1 | 3-4 waves | 6-8 waves, or 256 FFT for sea | 8 waves, or 512 FFT for sea | [link](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) |
| **Buoyancy** | Reads the waves under the whole hull: the average lifts it, the differences tilt it. | Anything on water: boats, lanterns, ducks, leaves, buoys. | 0 | 3 x 3 hull points | 5 x 3 hull points or more, same waves as the surface | same as high | [link](https://www.gamedeveloper.com/programming/water-interaction-model-for-boats-in-video-games) |
| **Ripple simulation** | A small wave simulation around the camera. Boats, fish and falling petals push it, rings meet and bounce. | Water seen closer than about 25 m with anything touching it. | 2 | 256 grid over 40 m, or drawn rings | 512 grid over 40 m, 60 steps a second, follows the camera in whole cells | 512 to 1024 grid, let it settle 5 s first | [link](https://matthias-research.github.io/pages/publications/hfFluid.pdf) |
| **Flow map** | A small picture of speed and direction, solved from the real shoreline, carries ripples, foam and floating things. | Rivers, streams, canals, water below a fall. Not still lakes. | 1 | same map, one layer of ripples | 256 x 512 map; two phases half a cycle apart; cycle divides the loop | same as high | [link](https://catlikecoding.com/unity/tutorials/flow/texture-distortion/) |
| **Falling water** | Drops hundreds of streams over the lip and follows each one: it speeds up, strikes ledges, spreads and tears. Soft strands and thousands of drops ride those paths, so dark rock shows between them. | Every waterfall, cascade or weir that is a main thing in the picture. A far, tiny fall can stay a painted strip. | 2 | 260 streams, 4,000 drops | 760 streams, 26,000 drops | 1,500 streams, 60,000 drops | [link](https://en.wikipedia.org/wiki/Drag_(physics)) |
| **Water particles** | Drops follow a thrown path, streak along their speed and fade when smaller than a pixel. Mist drifts and thins toward the water. | Waterfalls, fountains, surf, rapids, a fast boat. | 1 | about 1,200 | about 7,600, drops 1 to 3 cm | 20,000 or more | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) |
| **Caustics** | Projects moving bright lines on the bottom, fading with depth. | Clear shallow water in sun. | 1 | one animated pattern | two layers, slight colour split | two layers, slight colour split | [link](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics) |

## Movement

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Wind and plant animation** | Trunk sways slowly, branches follow late, leaves flutter fast. | Any plant, cloth or flag. Still plants look like plastic. | 1 | 2 layers of sway | 3 layers plus travelling gusts | 3 layers plus travelling gusts | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) |
| **Cloth simulation** | Points joined by fixed lengths fall, swing and settle, pinned where the cloth is held. | Curtains, veils, flags, table cloth, sails: cloth held at a few points. | 1 | play the same baked movement | simulate once: 13 x 17 points, 64 frames, 8 s loop, saved as a 3D texture | same bake, or 40 x 60 points and self-collision | [link](https://www.cs.cmu.edu/afs/cs/academic/class/15462-s13/www/lec_slides/Jakobsen.pdf) |
| **Fish animation** | A wave travels down the body, stronger at the tail; paths curve and pause. | Ponds, tanks, skies with birds. | 1 | 6-10 | 20-40 | any number | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) |
| **Spine modeling** | Bends a body along a curved centre line and turns every slice with the slope, so it curls and never shears. Stems sink as they lean, so they keep their length. | Fish, snakes, tails, ropes, reeds, flower stems, necks. | 0 | same, done per vertex | bend grows with distance squared toward the tail; turn normals too | same as high | [link](https://gdcvault.com/play/1024409/Creating-the-Art-of-ABZU) |
| **Drifting particles** | Small things drift and tumble at different depths. | To show air and depth. Keep it sparse. | 1 | 60-150 | 400-1500 | any number | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) |
| **Particle flow field** | Particles form a veil, wave, globe or galaxy and drift in swirling air that never bunches up. The pointer can push them aside. | Tech, music, event and brand pages where particles are the main thing. | 2 | 32,000 | 100,000, worked out on the graphics chip | 170,000 | [link](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) |
| **Lens-blurred particles** | Each particle has a real size and blurs with its distance from the focus. A larger blur is fainter, because the same light covers more area. | Always with dust, snow, sparks, fireflies and particle pages. | 1 | same | same | same | [link](https://en.wikipedia.org/wiki/Circle_of_confusion) |

## Camera and finish

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Blue-noise sampling** | Spreads sampling error evenly, so few samples look smooth. | With soft shadows, AO, fog steps and smooth gradients. | 0 | 1 px dither at the end | noise offsets each sample | noise offsets each sample | [link](https://developer.nvidia.com/blog/rendering-in-real-time-with-spatiotemporal-blue-noise-textures-part-1/) |
| **Geometric specular anti-aliasing** | Raises roughness where normals change faster than pixels. | Shiny bumpy surfaces that flicker when moving. | 0 | on | on | on, plus supersampling | [link](https://www.jcgt.org/published/0010/02/02/) |
| **Temporal or multisample anti-aliasing** | Averages edges over samples or frames. | Nearly always one kind. Thin grass and wires need it most. | 2 | 2x MSAA | 4x MSAA, or TAA if nothing ghosts | render at 2x size and scale down | [link](https://research.activision.com/publications/2020-03/dynamic-temporal-antialiasing-and-upsampling-in-call-of-duty) |
| **Tone mapping** | Fits real brightness into a screen. | Always. AgX for scenes, Khronos Neutral when product colour must match. | 0 | on | on | on | [link](https://modelviewer.dev/examples/tone-mapping) |
| **Complementary colour** | Leans all colours a little toward one pair of opposites, such as blue and gold: warm lights, cool shadows. | Film look, golden hour, blue hour, brands with two colours. Not when product colours must be exact. | 0 | same, a few lines in the last step | pull 10 to 15 % | pull 10 to 15 % | [link](https://igl.ethz.ch/projects/color-harmonization/) |
| **Colour management** | Works in linear light, outputs sRGB, tags video correctly. | Always. | 0 | on | on | tag bt709, compare with the scene | [link](https://threejs.org/manual/#en/color-management) |
| **Depth of field** | Blurs in front of and behind the subject. | Products, flowers, portraits of things. Not behind text the user must read. | 3 | skip, or blur a baked background | small, 16-32 taps | accumulate lens samples | [link](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/) |
| **Motion blur** | Smears fast movement as a shutter does. | Film with fast camera moves. Rarely live. | 2 | skip | skip or very low | average 8-16 sub-frames, half-frame shutter | [link](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/) |
| **Cinematic finish** | Gentle bloom, grade, vignette and grain, in that order. | Films, pictures and moods. For games keep only tone mapping and light grading; vignette and grain hide things. | 1 | grade and vignette only | bloom 0.1-0.25, grain 0.02 | bloom 0.1-0.25, grain 0.02 | [link](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/) |
| **Accumulated samples** | Draws a film frame 12 to 16 times, each at a slightly different moment, pixel place, lens point and sun point, and averages them. Smooth edges, motion blur, lens blur and soft shadows come together. | Every rendered film and final still. Never live. | 3 | skip | skip | 12-16 samples, 4x MSAA, 32-bit sum in linear light | [link](https://pbr-book.org/4ed/Sampling_and_Reconstruction/Halton_Sampler) |

## Speed

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Level of detail and impostors** | Swaps far objects for simpler meshes or pictures of themselves. | Forests, crowds, cities, big scenes. | 1 | 2 levels, cut beyond 60 m | 3 levels, pictures beyond 100 m | usually off | [link](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735) |

## Games

| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |
|---|---|---|---|---|---|---|---|
| **Frame budget, fixed step, dynamic resolution** | Gives every part of a frame a time limit, moves the game in equal steps and draws fewer pixels when the device falls behind. | Every game and every live page. | 0 | 30 or 60 a second, resolution 0.6 to 1 | 60 a second or more, resolution 0.67 to 1 | not needed | [link](https://gafferongames.com/post/fix_your_timestep/) |
| **Shader warm-up** | Builds every material and sends every shape to the chip while loading, so the first turn or explosion does not freeze. | Every game, and live pages with several views. | 0 | while loading: compile, then look in 6 directions | same, plus one hidden copy of every effect | not needed | [link](https://threejs.org/docs/pages/WebGLRenderer.html) |
| **Character collision and foot placement** | Keeps feet on the ground, stops at trunks and cliffs, slides along walls. With a visible body, each foot is set on the slope. | Every game with somebody who walks. | 1 | one body shape, ground height, round blocks | full collision, feet placed by animation | by hand or by animation | [link](https://docs.godotengine.org/en/stable/classes/class_characterbody3d.html) |
| **Gameplay readability** | Keeps enemies, paths, dangers and things to pick up clearer than the scenery, also in fog, darkness and for colour-blind players. | Every game. It wins over realism whenever the two disagree. | 0 | strong outlines, almost no screen effects | subtle light or rim on what matters | not needed | [link](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) |
| **Temporal upscaling** | Draws a smaller picture, shifts it by part of a pixel every frame and rebuilds the full size from earlier frames. | Games where the graphics chip is the limit. Needs motion data for everything that moves. | 1 | skip; draw at 0.75-0.85 and scale up plainly | 0.67 for quality, 0.5 for speed | not needed | [link](https://research.activision.com/publications/2020-03/dynamic-temporal-antialiasing-and-upsampling-in-call-of-duty) |
| **Clustered (Forward+) lighting** | Cuts the view into small boxes and lights each one only with the lamps that reach it. | Many small lamps that overlap: towns at night, spells, headlights. Pointless for one sun and four lamps. | 2 | skip; 2-4 real lamps, the rest only glow | many small lamps, 4-8 of them with shadows | not needed | [link](https://diglib.eg.org/handle/10.1111/cgf.12319) |
| **Light and reflection probes** | Stores the bounced light and the reflections at many points, so a character in a red corridor turns slightly red. | Levels that stand still with characters that move. | 1 | few baked points, one reflection per room | dense points, blended reflections | path traced or baked | [link](https://jcgt.org/published/0008/02/01/) |
| **Impostors and level steps** | Swaps far trees and houses for simpler shapes, then for flat pictures taken from several sides. | Forests, crowds and cities with a long view. | 1 | 2-3 steps, pictures early | 3-4 steps with a soft change | real shapes | [link](https://shaderbits.com/blog/octahedral-impostors) |
| **Occlusion and GPU culling** | Skips objects outside the view or behind others before they cost anything. | Cities, rooms, forests. The view test is built in everywhere; hidden-behind-a-wall is not. | 0 | split the world in chunks, view test only | occlusion or GPU culling from the engine | not needed | [link](https://docs.godotengine.org/en/stable/tutorials/3d/occlusion_culling.html) |
| **World and texture streaming** | Loads the parts near the player while playing and forgets the parts behind. | Open worlds, or when pictures do not fit in memory. Not for one small level. | 1 | small chunks, small pictures, strict memory limit | chunks ahead of the player, KTX2 pictures | not needed | [link](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine) |
| **Transparency budget** | Limits how many see-through layers cover one pixel, and draws big soft smoke in a smaller picture. | Smoke, rain, magic, dense leaves. | 1 | at most about 3 layers, small sprites | smoke at half size, at most about 8 layers | no limit | [link](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) |
| **Shadow cascades** | Uses several shadow pictures: a fine one around the player and coarse ones far away. | Outdoor games and long walks. A fixed small scene needs one. | 2 | skip; one shadow picture that follows the player | 3-4 pictures | one large picture | [link](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine) |

## Tested or not

These newer entries say whether the starter in this skill really runs them. "no" means: taken from the linked source, not tried here.

| Technique | Tested here |
|---|---|
| Accumulated samples | yes, in the starter |
| Frame budget, fixed step, dynamic resolution | yes, in the starter |
| Shader warm-up | it runs in the starter; no gain measured in one small scene |
| Character collision and foot placement | walking and blocking yes; foot placement no |
| Gameplay readability | no |
| Temporal upscaling | no |
| Clustered (Forward+) lighting | no |
| Light and reflection probes | no |
| Impostors and level steps | no |
| Occlusion and GPU culling | no |
| World and texture streaming | no |
| Transparency budget | no |
| Shadow cascades | no |
