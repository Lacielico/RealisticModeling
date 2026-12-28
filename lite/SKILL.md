---
name: realistic-modeling-lite
license: Free to use, not to claim or resell. See LICENSE.md
description: Helps make 3D scenes, website backgrounds, product pictures and textures look real. Turns plain words into a plan of realism techniques (light, shadows, materials, water, plants, wind, camera, speed) with settings for the viewer's device, and makes seamless PBR texture sets. Use this whenever someone wants something to look realistic, natural, cinematic, premium, cozy or alive, says a scene looks fake, plastic, flat, blurry, harsh or laggy, or asks for a 3D scene, an animated background, a landscape, building, room, product shot, cloth, a walkable world, or a seamless or PBR texture, in Three.js, WebGL, Blender, Unity, Unreal, Godot or any other engine, even if they never say "realistic".
---

# Realistic Modeling Lite

Turn an everyday request into something that looks real, on the device it will be seen on. The person tells you what they want to see. You choose the techniques and write the scene.

This edition holds a planner, a texture maker and guides. It has no ready-made scenes and no tools for taking pictures or rendering video: use the tools of the project or engine you work in.

## 1. Translate the request

Run this first, with the person's own words. It needs only Python.

```
python scripts/plan.py "a cozy rainy cafe background for my site, must run on phones"
```

It prints what it understood, how to make it, the techniques with settings, how they help or fight each other, the limits for the device, and which effects must be visible for this kind of scene. Read the "What I understood" part critically: you know the conversation, the script only knows words. If the scene will hold things nobody named, such as a lamp by the lake, add their lists from `references/scenes.md`. Correct a wrong guess with `--subject`, `--output` or `--device`. If Python is missing, use `references/plain-words.md` and `references/techniques.md` by hand. For other languages, translate the request to English first (common Indonesian words already work).

Then tell the person in one or two plain sentences what you will make. Leave out technique names unless they use them first. Ask only when the answer changes the result a lot and cannot be guessed, and ask at most one question.

## 2. Pick the way to make it

| Result | Way |
|---|---|
| Background, or anything for phones and weak laptops | Render a loop once, play it as video, if you have a way to render. Otherwise a light live scene and a still picture |
| Video | Render frame by frame. Screen-record only real gameplay |
| The visitor moves things (turn a product, walk around) | Live 3D within the device limits |
| A game, or a place to walk through | Live, speed and clear sight before beauty: read `references/games.md` first |
| Picture | One frame, drawn at twice the size and shrunk, or averaged from many samples |
| Texture | `scripts/texture.py`, no 3D scene needed |

A rich scene that stutters feels less real than a video of it.

## 3. Build

- **In an existing project or another engine**: keep its tools. Use the plan's techniques and settings, and read the guides it names.
- **From nothing, for the web**: write a small Three.js scene yourself, for this request. Start with the subject, the ground and one light, and add from the plan.
- **A texture**: `python scripts/texture.py "old mossy stone wall" --out out/wall` (needs `pip install pillow numpy`). `--list` shows the 12 materials.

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
| `references/web-and-video.md` | speed, phones, rendering and playing video |

## 4. Look, then fix

Looking is the step that makes it real. Do not judge from code or from a small thumbnail. Take full-size stills with whatever you have: a browser tool, the engine's own screenshot or render, or ask the person for a screenshot. Then ask:

1. Does anything float, sink, or stand where it cannot stand?
2. Do light and shadow agree on one sun or lamp? Is there a dark line where things touch?
3. Is any surface perfectly even, or repeating?
4. Is it sharp where the eye goes, with no shimmering, blocks or stairs?
5. Would the text on top still be readable?

Also check the framing: something near, one subject, one far outline. An empty view needs a better place for the camera or an object, not more effects.

Then switch each important effect off and on and compare. An effect can be in the code and still not reach the picture.

Fix the worst fault, look again, and repeat until nothing stands out. Check at the size the person really uses, and also narrow like a phone.

## 5. Hand over

Say what was made, where it is, how to use it, and what you could not check. If you could not look at the result, say so. Offer changes in everyday words: warmer, calmer, more wind, older, darker.
