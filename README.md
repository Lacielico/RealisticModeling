# RealisticModeling

A skill that teaches AI coding tools to make 3D scenes, videos, website backgrounds, product pictures and textures look real.

You describe what you want in everyday words. The skill works out the light, materials, water, plants, wind and camera, and adjusts them to the device it will be seen on. You do not need to know any technique names.

![Nine pictures made with the starter scenes in this repository](docs/examples.jpg)

*Every picture above is drawn by the code in this repository, each from one sentence.*

![A river with a waterfall and a rowing boat, a lake at blue hour, and curtains moving in a room](docs/water.jpg)

*Say "river" and the whole set comes along: reflection, bent light, ripples, current, wet banks and a boat that floats. Say "waterfall" and the water is dropped over a cracked cliff and breaks on its ledges.*

![Desert dunes, a snowy village at night, a particle veil, a particle galaxy, a perfume bottle in gold dust and a mountain meadow](docs/worlds.jpg)

*For 3D websites: "desert dunes", "snowy mountain village at night", "floating glowing particles", "particle galaxy", "gold particles around a perfume bottle", "mountain landscape at noon".*

![A forest and a waterfall seen while walking through them](docs/walk.jpg)

*Games: "a realistic forest game people can walk around in, on phones", drawn live by the built-in graphics of a laptop. Walk with the keys, a mouse or two thumbs.*

## Try saying

- "a cozy cafe background for my website, raining outside, most people use phones"
- "short video of an old temple at night with lanterns"
- "show my coffee mug on a white background, people can turn it"
- "a rowing boat on a calm lake at blue hour"
- "seamless old brick wall texture, a bit mossy"
- "my scene looks fake and plastic, please fix it"

Common Indonesian words work too, for example "latar belakang danau saat senja".

## Install

Get the files first:

```
git clone https://github.com/Lacielico/RealisticModeling.git
cd RealisticModeling
```

Then copy the skill to where your tool looks for it:

| Tool | Command |
|---|---|
| Claude Code | `python install.py claude` |
| Codex | `python install.py codex` |
| Cursor | `python install.py cursor` |
| Gemini CLI | `python install.py gemini` |
| GitHub Copilot, VS Code | `python install.py copilot` |
| Several tools at once | `python install.py shared` |

Add `--project path/to/project` to install for one project only. `python install.py --list` shows the folders. Start a new chat afterwards.

Other ways:

- **Any tool that opens folders**: put this repository in your project and say "read SKILL.md in the RealisticModeling folder and follow it". Tools that read `AGENTS.md` find it by themselves when they work inside this folder.
- **By hand**: copy the folder into your tool's skills folder and name it `realistic-modeling`.
- **Claude app**: zip the folder and upload it as a skill in the settings, if your plan allows skills.
- **`npx skills add Lacielico/RealisticModeling`**: a separate installer by Vercel that knows many more tools. It sends usage statistics unless you set `DISABLE_TELEMETRY=1`.

Tool documentation: [Codex](https://developers.openai.com/codex/skills), [Cursor](https://cursor.com/docs/skills), [Gemini CLI](https://geminicli.com/docs/cli/skills/), [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills), [the open skill format](https://agentskills.io).

### What was tested

- The installer: all folder layouts above, on Windows.
- The effects: `effects.mjs` on the river, lake and curtain scenes. The same moment drawn twice differs by 0 %. In the river scene with a strong card, reflection changes 88 % of the water, the current 45 %, spray 34 %, ripples 19 % and fish 4 %. The cliff changes 55 % of the whole picture, the falling strands 14 % and the drops 7 %. In a particle page, the particles change 42 % of the picture, the swirling air 60 % and the lens blur 32 %.
- Loops: second 0 against second 8 differs by 0 to 0.01 % in the particle, dune, snow and mountain scenes. The waterfall differs by 9 %, so its film needs the hidden seam.
- Film samples: 12 pictures averaged into one frame keep the same colours as a single picture (average within 0.4 of 255), with smoother leaves and edges. Tested on built-in graphics at small sizes only.
- Walking: 9 rules hold (speed, slopes, trunks, water, jumping, the same path at 30, 60 and 144 pictures a second). With real key presses on an Intel UHD chip, the forest ran at 53 to 56 a second and the waterfall at 43 to 46, both drawn at 768 to 786 pixels wide, with feet at most 3 cm off the ground.
- Touch: 10 rules hold with two simulated thumbs in a phone-sized Chrome window (left walks, right looks, both at once, lifting stops). An older Intel UHD 620 chip drew the forest at 34 to 43 a second there, 506 pixels wide.
- Not tested: a real phone, anything in Unity, Unreal or Godot, and the techniques marked "no" in `references/techniques.md`.
- The river scene ran at 50 frames a second on one laptop's built-in Intel graphics, in the light version. The time each single effect costs was not measured.
- Claude Code: the skill was built and its scripts and scenes were run there.
- Codex 0.147: it lists the skill and picks it by itself for an everyday request. A full build in Codex has not been tested.
- Cursor, Gemini CLI, GitHub Copilot and `npx skills`: set up from their documentation, not run.
- macOS and Linux: not tested.

## What you need

| For | Needed |
|---|---|
| Planning | Python 3.8 or newer |
| Textures and picture checks | `pip install pillow numpy` |
| Web scenes and stills | Node 22 or newer, and Chrome, Edge or Chromium |
| Video | [ffmpeg](https://ffmpeg.org/download.html) |

## Use it without an AI tool

```
python scripts/plan.py "a misty lake at sunrise, for my website"
python scripts/texture.py "wet cobblestone" --size 1024 --out out/cobble

cd assets/web && npm install && cd ../..
python scripts/plan.py "a misty lake at sunrise, for my website" --json assets/web/plan.json
node scripts/capture.mjs assets/web out --gpu high --params "tier=high"
node scripts/film.mjs assets/web out --seconds 8 --loop
```

![Twelve seamless materials made by texture.py](docs/textures.jpg)

## What is inside

| Path | What |
|---|---|
| `SKILL.md` | the steps an AI tool follows |
| `scripts/plan.py` | turns everyday words into a plan |
| `scripts/texture.py` | seamless texture sets, 12 materials |
| `scripts/capture.mjs`, `effects.mjs`, `film.mjs`, `check_image.py` | stills, speed, on/off check of every effect, video, and checks |
| `assets/web/` | Three.js starter: landscape, lake, river, waterfall, boat, plants, building, room, product, cloth |
| `references/` | short guides with sources, [all 74 techniques](references/techniques.md), [what each scene needs](references/scenes.md), [the word list](references/plain-words.md) |
| `evals/` | example requests for testing the skill |

## Limits

- The starter scenes are a base to build on. They cover common subjects, not people or animals other than fish.
- It guides techniques such as path tracing and FFT oceans, but the starter does not contain them. See the end of [web-and-video.md](references/web-and-video.md).
- Live scenes on weak laptops run in a lighter version. For the best look everywhere, use a video.

## Credits

The techniques come from published work, linked in each guide. No code was copied from those sources. The starter uses [three.js](https://threejs.org) (MIT), which `npm install` downloads.

## Licence

Free for personal and commercial work, including client work. You may not claim, re-upload or resell the skill itself. See [LICENSE.md](LICENSE.md).

Made by [Win Technologies](https://wintechnologies.id). If you publish the starter code, credit is needed. On finished work it is welcome:

> Made with Realistic Modeling by Win Technologies (https://wintechnologies.id)
