# For AI coding tools

This repository is one skill, written in plain Markdown with ordinary Python and Node scripts. It does not depend on any one AI tool.

- When the task is to make a scene, video, background, product picture or texture look real, read `SKILL.md` and follow it. File paths in it start from this folder.
- Start with `python scripts/plan.py "<the person's own words>"`. It picks the techniques, so do not ask the person to name them.
- Open files in `references/` only when the plan names them.

When changing this repository itself:

- Techniques live in `assets/techniques.json`, everyday words in `assets/words.json`, and what each kind of scene needs in `assets/scenes.json`. After editing any of them, run `python scripts/plan.py --write-docs` and `python scripts/test_plan.py`.
- After editing `assets/web/`, make a still with `scripts/capture.mjs` and look at it. Then run `scripts/effects.mjs` to see that every effect still reaches the picture.
- `lite/` builds a small edition where each script works alone. After changing `SKILL.md`, a guide, `plan.py` or `texture.py`, run `python lite/build.py` and `python lite/test.py`; the build says which rewording no longer fits.
