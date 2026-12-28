# Everyday words

Generated from `assets/words.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.

Use this when the script cannot run, or when a word is missing: pick the closest meaning. For other languages, translate first.

## Look and feel

| When someone says | Do this | Techniques |
|---|---|---|
| not so fake, less fake, looks fake, look fake, fake, looks like a game, looks cgi | looks fake: fix light, flaws and colour before adding detail | Surface imperfection, Global illumination, Ambient occlusion, Contact shadows, Curvature and edge wear, Tone mapping |
| plastic, looks plastic, like plastic, toy like, less plastic, plastik | plastic look: vary roughness, add light passing through | Surface imperfection, Subsurface scattering and translucency, Detail normal blending (RNM) |
| hd, 4k, 8k, high resolution, low resolution, low res, sharp | sharp and high resolution | Temporal or multisample anti-aliasing, Detail normal blending (RNM), Geometric specular anti-aliasing |
| smooth, not laggy, no lag, fast, light weight, lightweight, must run well | runs smoothly | Level of detail and impostors |
| wet, look wet, rainy, rain, after rain, puddle, puddles | wet surfaces | Wetness and puddles, Drifting particles |
| old, worn, aged, vintage, weathered, antique, used | old and used | Curvature and edge wear, Decals |
| new, clean, brand new, modern, minimal, minimalist, spotless | new and clean, but not perfect | drop Curvature and edge wear, drop Decals |
| sunset, golden hour, golden, warm light, late afternoon, warm, sunrise | warm low evening sun | Light mood (golden hour, day, night), Aerial perspective, Volumetric light |
| cozy, cosy, homey, candle, candles, candlelit, fireplace | small warm lights in a dim place | Lantern light, Volumetric light, Subsurface scattering and translucency |
| night, midnight, dark, moonlight, at night, malam, gelap | night with pools of light | Lantern light |
| evening, dusk, petang | evening, lamps just on | Lantern light, Aerial perspective |
| blue hour, twilight, after sunset, just after sunset, nightfall, jam biru, magrib | blue hour, the deep blue quarter hour after sunset | Blue hour, Lantern light, Aerial perspective, Complementary colour |
| neon, cyberpunk | glowing signs on wet ground | Lantern light, Wetness and puddles, Volumetric light |
| cloudy, overcast, soft light, soft shadows, gentle light, mendung | soft shadowless light | Soft shadows (PCSS) |
| sunny, bright, daylight, noon, summer, fresh, cerah | clear midday sun | (light only) |
| studio, studio light, white background, catalog, catalogue, e-commerce, ecommerce | clean studio light | Contact shadows, Soft shadows (PCSS) |
| fog, foggy, mist, misty, haze, hazy, smoky | air you can see | Volumetric light, Aerial perspective, Drifting particles |
| snow, snowy, winter, ice, icy, frozen, salju | snow | Drifting particles, Subsurface scattering and translucency |
| calm, peaceful, quiet, gentle, still, relaxing, tenang | slow, quiet movement | (light only) |
| windy, breeze, wind, alive, feels dead, too still, moving | wind | Wind and plant animation, Drifting particles |
| luxury, luxurious, expensive, premium, elegant, classy, fancy | rich but restrained: satin metal, deep contrast, slow camera | Clearcoat, Sheen, Anisotropic highlights, Depth of field, Soft shadows (PCSS) |
| not shiny, less shiny, too shiny, matte, matt, not glossy, satin finish | less glare: raise roughness, satin not mirror | drop Clearcoat |
| shiny, glossy, polished, reflective, mirror, chrome, mengkilap | glossy | Clearcoat, Geometric specular anti-aliasing |
| soft, softer, smooth texture, harsh, too harsh, rough looking, halus | soft surfaces: finer grain, lower contrast, gentle light | Sheen, Soft shadows (PCSS) |
| dreamy, magical, fairytale, fairy tale, romantic, ethereal, fantasy | dreamy: glow, haze, slow drift | Volumetric light, Drifting particles, Subsurface scattering and translucency, Depth of field |
| cinematic, movie, like a movie, film look, epic, dramatic, moody | like cinema | Cinematic finish, Volumetric light, Depth of field, Motion blur, Aerial perspective |
| glass, transparent, see through, crystal, clear bottle, kaca, kristal | glass or see-through | Refractive water, Fresnel reflection, Thin-film iridescence |
| metal, steel, gold, silver, brass, copper, iron | metal | Anisotropic highlights, Geometric specular anti-aliasing, Curvature and edge wear |
| rock, rocks, rocky, stone, mossy, moss, batu | stone or concrete: rough, with sharp relief | Triplanar mapping, Curvature and edge wear |
| lantern, lanterns, lamp light, fairy lights, string lights, lampion, lentera | lamps and lanterns | Lantern light, Subsurface scattering and translucency |
| fish, koi, birds, butterflies, ikan, burung, kupu kupu | fish and animals | Fish animation |
| petals, falling petals, confetti, floating dust, kelopak | petals or confetti in the air | Drifting particles |
| blurred background, focus on, bokeh, portrait look, macro, close up, close-up | focus on one thing, blur the rest | Depth of field, Detail normal blending (RNM) |
| flat, looks flat, boring, dull, no depth, datar | looks flat: add shadow, air and stronger light direction | Ambient occlusion, Soft shadows (PCSS), Contact shadows, Aerial perspective, Volumetric light |
| floating, floats, not touching the ground, hovering, melayang | things seem to float | Contact shadows, Ambient occlusion |
| repeating, repetitive, same pattern, looks tiled, visible tiles, berulang | repeats too obviously | Stochastic / hex tiling, Decals |
| pearl, iridescent, holographic, bubble, bubbles, rainbow shine, mutiara | soap-bubble or pearl colours | Thin-film iridescence |
| colours clash, colors clash, colours match, colors match, matching colours, matching colors, colour harmony | colours that match each other | Complementary colour |
| curtain blowing, curtains blowing, cloth simulation, flowing fabric, billowing, fluttering, berkibar | cloth that swings | Cloth simulation |
| ripples, ripple, water rings, splash, splashes, splashing, riak | rings and splashes on water | Ripple simulation |

## What is being made

| Words | Meaning |
|---|---|
| landscape, mountain, mountains, hill, hills, valley, nature, scenery, island, desert, dunes, sahara | outdoor scenery |
| water, lake, river, ocean, sea, beach, pond, pool, waterfall, underwater, aquarium, waves | water is the main thing |
| forest, tree, trees, flower, flowers, garden, jungle, plant, plants, blossom, sakura, rose | trees, flowers or a garden |
| building, house, temple, castle, city, street, tower, village, town, architecture, facade, palace | a building or street seen from outside |
| room, dungeon, corridor, hallway, interior, kitchen, cafe, restaurant, bedroom, living room, office, hotel | a room |
| product, bottle, perfume, watch, phone, shoe, shoes, sneaker, sneakers, jewelry, jewellery, ring | one object, shown well |
| fabric, cloth, silk, satin, velvet, curtain, curtains, linen, wool, denim, dress, flag | cloth or something soft |
| particles, particle, galaxy, nebula, stardust, floating dots, glowing dots, partikel, galaksi | a page of drifting particles |
| texture, textures, material, seamless, tileable, tile, tiles, pattern, normal map, pbr maps, surface, wall | a surface to put on other things |

## What they want to get

| Words | Meaning |
|---|---|
| video, film, movie, clip, reel, reels, tiktok, mp4, animation, trailer, commercial, ad | a video file |
| background, backdrop, wallpaper, hero section, behind the text, behind my text, header, banner, screensaver, latar, latar belakang | a quiet looping picture behind text |
| image, picture, photo, render, still, poster, shot, screenshot, thumbnail, cover, gambar, foto | one still picture |
| seamless, tileable, texture, textures, normal map, pbr maps, texture set, texture pack, tekstur | a set of image files for a surface |
| game, games, video game, gameplay, playable, first person, first-person, third person, third-person, platformer, rpg, open world | a game or a place people walk through |
| website, web, webpage, page, site, landing page, interactive, browser, three.js, threejs, webgl, react | a live 3D page people can move in |

## Where it will be seen

| Words | Meaning |
|---|---|
| phone, phones, mobile, old laptop, cheap laptop, slow, slow computer, laggy, lag, everyone, guests, customers | phones and ordinary laptops |
| gaming pc, my pc only, rtx, strong computer, kiosk, desktop only, workstation, unreal, unity | a computer with a strong graphics card |
