# Water

Order of importance: reflection, depth colour, shore, waves, then refraction and caustics.

1. **Reflection.** `F = 0.02 + 0.98 * (1 - N·V)^5`. Water mirrors at low angles and is clear when you look down. A pond with fish needs a camera 3 m up looking down, or you see only sky.
2. **Depth colour.** Red fades first: `exp(-path * vec3(.62, .26, .20))` per metre for clear lake water. Take the path length from the bed height along the view, not from a constant.
3. **Shore.** Blend to clear over the last 10 to 20 cm and add a thin moving line of foam broken up by noise. This also hides the edges of the ground mesh.
4. **Waves.** Three or four travelling waves plus fine noise. Work the slope out directly. Pond nearly flat, lake 1 to 3 cm, sea needs Gerstner or FFT. Fade fine ripples with distance.
5. **Bending.** Copy scene colour and depth before drawing water, then read them with an offset from the normal times the depth. Reject samples that are in front of the water, or leaves on the bank smear into it.
6. **Caustics.** Two moving layers, combined with `min`, added only to the sunlit bed and fading by about 2 m.

Common faults:
- Milky water: reflection and body colour are both added at full strength. Mix them with F.
- Oil: waves too smooth or roughness exactly 0.
- Jelly: waves too slow for their length. Deep-water speed grows with the square root of wavelength.
- Puddles everywhere: they collect in low spots, on flat ground only, and have hard edges in the reflection but soft edges in darkness.
- Rain: small rings that grow and fade, not bouncing drops.

Sources: [wave models, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models), [caustics, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics), [refraction, GPU Gems 2](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-19-generic-refraction-simulation).
