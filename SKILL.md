---
name: realistic-modeling
license: Free to use, not to claim or resell. See LICENSE.md
description: Makes 3D scenes, videos, website backgrounds, product pictures and textures look real. Works out from plain words which realism techniques are needed (light, shadows, materials, water, plants, wind, camera, speed) and sets them for the viewer's device, so nobody has to know the technical names. Use this whenever someone wants something to look realistic, natural, cinematic, HD, premium, cozy or alive, says a scene looks fake, plastic, flat, blurry, harsh or laggy, or asks for a 3D scene, a looping or animated background, a rendered video, a realistic game or walkable world, a landscape, building, room, product shot, cloth, or a seamless or PBR texture, in Three.js, WebGL, Blender, Unity, Unreal, Godot or any other engine, even if they never say "realistic".
---

# Realistic Modeling

Turn an everyday request into something that looks real, on the device it will be seen on. The person tells you what they want to see. You choose the techniques.

## 1. Translate the request

Run this first, with the person's own words. It needs only Python.

```
python scripts/plan.py "a cozy rainy cafe background for my site, must run on phones" --json plan.json
```

It prints what it understood, how to make it, the techniques with settings, how they help or fight each other, the limits for the device, and which effects must be visible for this kind of scene. A river, for example, always gets reflection, bending, ripples, a wet shore, a current and floating things. Read the "What I understood" part critically: you know the conversation, the script only knows words. If the scene will hold things nobody named, such as a lamp by the lake, add their lists from `references/scenes.md`. Correct a wrong guess with `--subject`, `--output` or `--device`. If Python is missing, use `references/plain-words.md` and `references/techniques.md` by hand. For other languages, translate the request to English first (common Indonesian words already work).

Then tell the person in one or two plain sentences what you will make, for example: "I'll make a quiet looping video of a warm cafe with rain on the window, so it runs smoothly on phones." Leave out technique names unless they use them first. Ask only when the answer changes the result a lot and cannot be guessed, and ask at most one question.

## 2. Pick the way to make it

| Result | Way |
|---|---|
| Background, or anything for phones and weak laptops | Render a loop once, play it as video. Everyone sees the full quality. |
| Video | Render frame by frame. Screen-record only real gameplay. |
| The visitor moves things (turn a product, walk around) | Live 3D within the device limits |
| A game, or a place to walk through | Live, speed and clear sight before beauty: read `references/games.md` first |
| Mostly a film with a few live parts | Film behind, small live layer on top |
| Picture | One frame, drawn at twice the size and shrunk, or averaged from many samples |
| Texture | `scripts/texture.py`, no 3D scene needed |

This choice matters more than any single effect: a rich scene that stutters feels less real than a video of it.

## 3. Build

- **In an existing project or another engine**: keep its tools. Use the plan's techniques and settings, and read the guides it names.
- **From nothing, for the web**: copy `assets/web/` into the project, run `npm install` there, put `plan.json` beside `index.html`, and serve the folder. It already builds landscape, lake, pond, river, waterfall, boat, plants, building, room, product and cloth scenes from the plan. Treat these as a tested starting point: change `lib/scenes.js` until it shows what the person asked for, not a stock scene. A product can load the person's own model: add `"model": "file.glb"` to the plan.
- **A texture**: `python scripts/texture.py "old mossy stone wall" --out out/wall`

Work in this order, because each step hides or exposes faults in the next: shapes and scale, light, materials with flaws, contact with the ground, air, movement, then the film finish. Most scenes that look fake have a light or material problem, and more detail does not fix that. Moving water that looks fake usually lacks its cause: build what it falls on or flows between first, then let the water follow it (`references/water.md`).

Read only the guides the plan points to:

| Guide | For |
|---|---|
| `references/scenes.md` | what each kind of scene needs, and what it looks like when an effect is missing |
| `references/shapes.md` | terrain, trees, buildings, repeated parts |
| `references/materials.md` | surfaces, wear, wetness, cloth, textures |
| `references/light.md` | sun, blue hour, night, lamps, shadows, mist, light through leaves |
| `references/water.md` | lakes, rivers, waterfalls, sea, puddles, ripples, floating, spray |
| `references/motion.md` | wind, cloth, fish, stems, petals, rain, loops |
| `references/finish.md` | colour, sharpness, camera, film look |
| `references/together.md` | which techniques need, strengthen or fight each other; film, web or game |
| `references/games.md` | games: speed, walking, clear sight, names in Unity, Unreal, Godot and Three.js |
| `references/web-and-video.md` | speed, phones, rendering and playing video, what the starter does not do |

## 4. Look, then fix

Looking is the step that makes it real. Do not judge from code or from a small thumbnail.

```
node scripts/capture.mjs <folder or address> out --times 0,3        full-size stills, errors, triangle count
node scripts/capture.mjs <folder or address> out --fps --gpu low    speed on the weak graphics chip (add --mobile for a phone view)
node scripts/effects.mjs <folder or address> out                    switches each effect off and on: does it really show?
node scripts/film.mjs <folder or address> out --seconds 8 --loop    looping video, H.264 and AV1, plus a first picture (--quick for a test)
node scripts/play.mjs <folder or address> out --gpu low             walks through a game scene: speed, hiccups, feet on the ground
python scripts/check_image.py look out/shot-0.png                   too dark, burnt out, flat, soft
python scripts/check_image.py compare out/still.png out/film.mp4    did the video change the colours?
python scripts/check_image.py loop out/film.mp4                     does it jump at the seam?
```

These need Node 22 or newer and Chrome, Edge or Chromium; `film.mjs` and film checks need ffmpeg; `texture.py` and `check_image.py` need `pip install pillow numpy`. Run a command without arguments to see its options.

Open every still at full size and ask:

1. Does anything float, sink, or stand where it cannot stand?
2. Do light and shadow agree on one sun or lamp? Is there a dark line where things touch?
3. Is any surface perfectly even, or repeating?
4. Is it sharp where the eye goes, with no shimmering, blocks or stairs?
5. Would the text on top still be readable?

Also check the framing: something near, one subject, one far outline. An empty view needs a better place for the camera or an object, not more effects.

Then run `effects.mjs`. An effect can be in the code and still not reach the picture. It first draws one moment twice, which must differ by 0 %, then counts the pixels each effect changes, inside the water area for water. In another project, give the page `window.renderAt(seconds)` and `window.effects = { ripples: (on) => ... }`.

Fix the worst fault, capture again, and repeat until nothing stands out. Check at the size the person really uses, and also narrow like a phone, because placement and even the shoreline can change.

## 5. Hand over

Say what was made, where it is, how to use it, and what you could not check. Offer changes in everyday words: warmer, calmer, more wind, older, darker.
