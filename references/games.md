# Games

A game is judged while moving. Steady speed, a body that belongs in the world, and seeing what matters come first. Beauty gets the time that is left.

**Tested here** means the starter runs it. **Not tested here** means it comes from the linked source. Say which is which when you hand over.

## Try it
Add `"play": "walk"` to plan.json (the planner does this for "game" and "walk around"), or `?walk` to the address. Landscapes, forests, meadows and shores then become walkable: W A S D or arrows, Shift, Space, mouse; on phones the left half walks and the right half looks.

```
node scripts/test_game.mjs                                              walking rules, no browser needed
node scripts/play.mjs assets/web out --gpu low --params "plan=plan.json&tier=low"     walks with real key presses and measures
node scripts/play.mjs assets/web out --touch --size 844x390 --params "plan=plan.json&tier=low"    the same with two simulated thumbs
```

It is a start, not a game engine: one person, about 20 m around the start, round blocks for trunks, stones and houses. No enemies, sound, saving, visible body or gamepad. Rooms and products are not walkable.

## Speed
| Aim | Time for one frame |
|---|---|
| 60 a second | 16.7 ms |
| 30 a second | 33.3 ms |

A split to begin with. It is a guess to correct by measuring, not a measurement:

| Work | 60 a second | 30 a second |
|---|---|---|
| Game rules, animation | 2.5 ms | 5 ms |
| Physics, paths | 1 ms | 2 ms |
| Preparing the drawing | 1.5 ms | 3 ms |
| Kept free for surprises | 2 ms | 4 ms |
| Graphics chip: shadows and depth | 3 ms | 6 ms |
| Graphics chip: surfaces and light | 5 ms | 11 ms |
| Graphics chip: see-through things | 2 ms | 4 ms |
| Graphics chip: screen effects | 2 ms | 4 ms |

Processor and graphics chip work side by side, so each column has two sums, and the slower side decides.

- **Find the slow side first.** Draw at half size. Much faster: the graphics chip is the limit, so cut pixels, see-through layers, shadows, then screen effects. Hardly faster: the processor is, so cut objects, separate draws, scripts and physics. Fewer pixels will not help there.
- **Look at the slowest frames, not the average.** Report the usual frame, the slowest 1 in 100 and the worst.
- **Fixed steps.** Move the game in equal steps of 1/60 s and draw between the last two. Then nobody runs faster on a faster screen. After a long pause skip time; do not catch up. *Tested here.* [Fix your timestep](https://gafferongames.com/post/fix_your_timestep/)
- **Warm up while loading.** Compile every material, then draw once in every direction, or the first turn can freeze. *Runs here, but the gain is not proven:* in one small forest the longest freeze was about 0.1 s with and without it. It matters more with many materials and effects.
- **Lower the resolution by itself** when frames are late for a while, never after one late frame. Change the size before drawing, not after: a new size wipes the canvas, and wiping it after drawing shows as a black flash. *Tested here:* 3 flashes before, none after. `play.mjs --blank` counts them. Phones slow down when they get hot, so also test after ten minutes: [Android thermal guide](https://developer.android.com/games/optimize/adpf).
- **See-through things** cost their area times their layers. Draw big smoke at half size and keep it out of the camera. *Not tested here.*

## A body that belongs
- Ground height for the feet must come from the same surface that is drawn. *Tested here.*
- Push out of round and boxy blocks instead of stopping dead, so one slides along a wall. *Tested here.*
- Too steep means sliding along, and water too deep means no entry. Show it: rock looks steep, deep water looks dark. *Tested here.*
- A human walks about 1.4 to 2 m a second and has eyes at about 1.6 to 1.7 m. Wrong numbers here make a good world feel like a toy.
- Third person: each foot goes to the ground under it, the hips sink to the lower foot, and the step length matches the distance moved, or feet skate. *Not tested here.*
- Unknown shapes from a file need a real collision library: [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) or [Rapier](https://rapier.rs/docs/user_guides/javascript/character_controller/) on the web. *Not tested here.*

## Seeing what matters
Realistic light hides things, and in a game that is unfair. These are design rules; try them with players.

- Give brightness contrast, movement and clean outlines to what can be used, and keep scenery calm where the player aims.
- Look at a still in grey: does the enemy, door or path still stand out? Never tell things apart by colour alone. [Contrast](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102), [colour](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103)
- Thin the haze where the game is played and keep it beyond. Limit how dark or bright the eye adapts when walking through a door.
- Leave focus blur, motion blur, lens dirt, vignette and grain off, or let the player choose. Camera shake and motion blur make some people sick: [motion](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117).
- Bushes to walk through and bushes that block must look different. What looks open must be open.
- Simplified far shapes may not close a gap or lose a weapon that the player needs to see.

## Names in each engine
Checked in the official documentation. Not tested here, except the Three.js entries marked with a star. Versions change: look the name up before using it.

| | Three.js | Unity 6 | Unreal 5 | Godot 4 |
|---|---|---|---|---|
| Upscaling and smooth edges | MSAA*; `TRAAPassNode` for WebGPU, no upscaler built in. `TAARenderPass` is for scenes that stand still | [STP](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/stp/stp-upscaler.html) in URP; [DLSS, FSR](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/Dynamic-Resolution.html) in HDRP | [Temporal Super Resolution](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine) | [TAA, FSR 2](https://docs.godotengine.org/en/stable/tutorials/3d/resolution_scaling.html) |
| Many lamps | none for WebGL; `TiledLighting` for WebGPU | [Forward+](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/rendering/forward-plus-rendering-path.html) | built into the standard renderer | [Forward+](https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html) |
| Bounced light | `LightProbe`, one point, no grid; bake the rest | [Adaptive Probe Volumes](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes.html) | [Lumen](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-global-illumination-and-reflections-in-unreal-engine) | [LightmapGI, VoxelGI, SDFGI](https://docs.godotengine.org/en/stable/tutorials/3d/global_illumination/introduction_to_global_illumination.html) |
| Far shapes | `LOD`, no impostors built in | [LOD Group](https://docs.unity3d.com/6000.0/Documentation/Manual/class-LODGroup.html) | [Nanite](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine) | [Visibility ranges](https://docs.godotengine.org/en/stable/tutorials/3d/visibility_ranges.html) |
| Many copies | `InstancedMesh`*, [`BatchedMesh`](https://threejs.org/docs/pages/BatchedMesh.html) | [GPU Resident Drawer](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/gpu-resident-drawer.html) | Nanite, instanced meshes | `MultiMesh` |
| Hidden things | view test only* | [GPU occlusion culling](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/gpu-culling.html) | built in | [`OccluderInstance3D`](https://docs.godotengine.org/en/stable/tutorials/3d/occlusion_culling.html) |
| Big worlds | write it yourself; KTX2 pictures | [Addressables](https://docs.unity3d.com/Packages/com.unity.addressables@2.3/manual/index.html) | [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine) | [background loading](https://docs.godotengine.org/en/stable/tutorials/io/background_loading.html); no world partition |
| Warm-up | [`compileAsync`](https://threejs.org/docs/pages/WebGLRenderer.html)* | look up "PSO tracing and warming" | [PSO precaching](https://dev.epicgames.com/documentation/en-us/unreal-engine/pso-precaching-for-unreal-engine) | [ubershaders, shader baker](https://docs.godotengine.org/en/stable/tutorials/performance/pipeline_compilations.html) |
| Shadows over distance | `CSM` add-on | cascades in URP and HDRP | [Virtual Shadow Maps](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine) | splits on the sun light |
| Walking | `lib/game.js`*, or a library | [`CharacterController`](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/CharacterController.html) | Character Movement, [IK Rig](https://dev.epicgames.com/documentation/en-us/unreal-engine/ik-rig-in-unreal-engine) for feet | [`CharacterBody3D`](https://docs.godotengine.org/en/stable/classes/class_characterbody3d.html); `SkeletonIK3D` is deprecated |

Do not rebuild in an engine what it already has. The settings in the plan (sizes, colours, amounts, moods) carry over; the shader code of the starter does not.

The list of missing techniques began as a review by another AI model. Names and links were then checked one by one, and wrong or outdated ones were removed.
