# Finish

Order: scene in linear light, ambient occlusion, sunbeams, focus blur, bloom, tone mapping, colour grade, vignette, grain. Bloom before tone mapping, grain last.

- **Tone mapping**: AgX for moody scenes, because bright colours fade gently. Khronos Neutral for products, because brand colours stay true. Set exposure so a mid-grey object looks mid-grey, then adjust to taste.
- **Colour**: colour textures are sRGB, all other maps are data. Work in linear light and convert once at the end. Converting twice gives a washed-out picture, and never converting gives a dark one.
- **Bloom**: only what is brighter than white, strength 0.1 to 0.25. If the whole picture is soft, the threshold is too low.
- **Depth of field**: only for close subjects, and always sharp on the subject.
- **Vignette** 0.2 to 0.4, **grain** 0.005 to 0.02. Grain also hides colour steps in skies, so keep a little even when nobody asked for film grain.
- **Contrast and richness**: compare the darkest and brightest areas in one still. Most scenes that look dull need less fill light, not a stronger filter.

## Sharpness
"Looks like low resolution" has several causes. Check them in this order:

1. The canvas is drawn smaller than it is shown. Compare `canvas.width` with its size on the page times `devicePixelRatio`.
2. The video is stretched, or compressed too hard.
3. Textures are too small for how close the camera is, or anisotropic filtering is off (use 8).
4. Bloom, focus blur or temporal anti-aliasing is too strong.

"Too harsh" is the opposite: sparkling highlights and thin bright edges. Render at twice the size and shrink with Lanczos, turn small bumps into roughness, and lower sharpening.

## Colours that belong together
Choose one pair of opposites, for example dusty blue and champagne gold. In the last step, take away the grey part of each pixel and pull the rest 10 to 15 % toward that axis. Add a little of the warm end to the lights and the cool end to the shadows. Above about 20 %, greens and pinks turn muddy. Never do this when a product must keep its exact colour.

Sources: [colour harmony](https://igl.ethz.ch/projects/color-harmonization/), [tone mapping compared](https://modelviewer.dev/examples/tone-mapping), [three.js colour management](https://threejs.org/manual/#en/color-management), [post processing, Jimenez](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/), [temporal anti-aliasing](https://research.activision.com/publications/2020-03/dynamic-temporal-antialiasing-and-upsampling-in-call-of-duty), [blue noise](https://developer.nvidia.com/blog/rendering-in-real-time-with-spatiotemporal-blue-noise-textures-part-1/).
