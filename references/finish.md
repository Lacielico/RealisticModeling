# Finish

Order: scene in linear light, ambient occlusion, sunbeams, focus blur, bloom, tone mapping, colour grade, vignette, grain. Bloom before tone mapping, grain last. This order suits films and pictures; an engine may place some steps itself.

- **Tone mapping**: AgX for moody scenes, because bright colours fade gently. Khronos Neutral for products, because brand colours stay true. Set exposure so a mid-grey object looks mid-grey, then adjust to taste.
- **Colour**: colour textures are sRGB, all other maps are data. Work in linear light and convert once at the end. Converting twice gives a washed-out picture, and never converting gives a dark one.
- **Bloom**: only what is brighter than white, strength 0.1 to 0.25. If the whole picture is soft, the threshold is too low.
- **Depth of field**: only for close subjects, and always sharp on the subject.
- **Vignette** 0.2 to 0.4, **grain** 0.005 to 0.02. Grain also hides colour steps in skies, so in films keep a little even when nobody asked for it. Leave vignette and grain out of games and exact product pictures, and dither by one step instead.
- **Contrast and richness**: compare the darkest and brightest areas in one still. Most scenes that look dull need less fill light, not a stronger filter.

## Many samples in every film frame
For rendered film this does more than any single effect. Draw the scene 12 to 16 times for every frame and average. Edges, leaves, glitter, motion blur, lens blur and soft shadows all improve together.

1. **Change a little per sample**: the time, spread over 0.4 of a frame and always rising so simulations stay right; the place inside the pixel; the point on the lens; the point on the sun, about 0.65 degrees wide; and the start of every dither pattern. Use evenly spread numbers (Halton), not random ones, which clump.
2. **Add up in linear light, 32-bit.** Bloom, tone mapping, grading and grain run once, on the average.
3. **Hold back glitter**: divide each sample by `1 + 0.22 * brightest channel` and undo that after averaging. One very bright sample otherwise leaves a stair-stepped edge.
4. **Keep the lens tiny.** With 16 samples an opening of 0.0007 (in projection units) was clean, and 0.0024 showed ghost copies of near things.
5. **Move the camera over the lens and shift the projection back**, so the focus stays still. Turning the camera instead blurs everything.
6. Mirrors in water may be drawn every second sample.
7. **Fading things out**: drop a pixel when "gone" is greater than the dither value of this sample. The average is a true fade and needs no sorting. A hard cut through noise looks like torn paper.

`lib/samples.js` does 1 to 6, and `film.mjs --samples 12` uses it. On a page that cannot do it, `film.mjs` draws at twice the size instead. In another project, a finished film took 0.3 to 0.7 s a frame at 2560 x 1440 on an RTX 4070 laptop. Try `--quick` first: averaging does not repair a bad shape or light.

## Sharpness
"Looks like low resolution" has several causes. Check them in this order:

1. The canvas is drawn smaller than it is shown. Compare `canvas.width` with its size on the page times `devicePixelRatio`.
2. The video is stretched, or compressed too hard.
3. Textures are too small for how close the camera is, or anisotropic filtering is off (use 8).
4. Bloom, focus blur or temporal anti-aliasing is too strong.

"Too harsh" is the opposite: sparkling highlights and thin bright edges. Average samples in a film, or render a still at twice the size and shrink with Lanczos, turn small bumps into roughness, and lower sharpening.

## Colours that belong together
Choose one pair of opposites, for example dusty blue and champagne gold. In the last step, take away the grey part of each pixel and pull the rest 10 to 15 % toward that axis. Add a little of the warm end to the lights and the cool end to the shadows. Bright yellow greens look like plastic: cool them toward sage first. Above about 20 %, greens and pinks turn muddy. Never do this when a product must keep its exact colour.

Sources: [colour harmony](https://igl.ethz.ch/projects/color-harmonization/), [tone mapping compared](https://modelviewer.dev/examples/tone-mapping), [three.js colour management](https://threejs.org/manual/#en/color-management), [post processing, Jimenez](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/), [temporal anti-aliasing](https://research.activision.com/publications/2020-03/dynamic-temporal-antialiasing-and-upsampling-in-call-of-duty), [blue noise](https://developer.nvidia.com/blog/rendering-in-real-time-with-spatiotemporal-blue-noise-textures-part-1/).
