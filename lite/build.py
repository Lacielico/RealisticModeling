#!/usr/bin/env python3
"""Build the Lite edition from this repository: python lite/build.py

Lite = SKILL.md, the guides, plan.py and texture.py, where each script works when it is copied alone into an empty folder.
Everything is taken from the full files, so change those. The build stops when a line it must reword is gone, or when a text
still names something Lite does not have. Result: out/realistic-modeling-lite.zip
"""

import inspect, json, re, shutil, sys, zipfile
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
OUT = ROOT / "out/lite"
read = lambda f: (ROOT / f).read_text(encoding="utf8")


def swap(text, name, pairs):
    for old, new in pairs:
        if text.count(old) != 1:
            sys.exit(f"{name}: expected once, found {text.count(old)} times: {old[:90]}")
        text = text.replace(old, new)
    return text


def between(text, name, start, end, new=""):
    if text.count(start) != 1 or end not in text[text.index(start) :]:
        sys.exit(f"{name}: part not found: {start[:90]}")
    i = text.index(start)
    return text[:i] + new + text[text.index(end, i) :]


def pack(value):
    """Data as Python text, in lines short enough to read in an editor."""
    s = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return "json.loads(\n" + "\n".join(f"    {s[i : i + 110]!r}" for i in range(0, len(s), 110)) + "\n)"


def data(name):
    d = json.loads(read(f"assets/{name}.json"))
    d.pop("_about", None)
    if name == "techniques":
        for t in d["techniques"]:
            if "tested" in t:
                t["tested"] = t["tested"].replace("in the starter", "in our own scenes")
    return d


def planner():
    t = read("scripts/plan.py")
    t = between(t, "plan.py", "ROOT = Path(__file__)", "SCENE = {", "\n".join([
        f"WORDS = {pack(data('words'))}",
        f"TECH = {pack(data('techniques')['techniques'])}",
        'BY = {t["id"]: t for t in TECH}',
        f"MAP = {pack(data('scenes'))}",
        f"LINKS = {pack(data('links')['links'])}",
        "",
    ]))
    t = between(t, "plan.py", "def docs():", "def main():")
    t = between(t, "plan.py", "    if o.write_docs:", "    if o.words:")
    return swap(t, "plan.py", [
        ("also save it for the web starter", "also save it as a file"),
        ("python plan.py --words | --write-docs          list the dictionary / rebuild the generated guides", "python plan.py --words                         list the dictionary"),
        ('    a.add_argument("--write-docs", action="store_true")\n', ""),
        ("copy assets/web and adapt it, or build in the user's own project", "build in the user's own project, or write a small scene for this request"),
        ("scripts/capture.mjs takes full-size stills and reads the frame rate and graphics chip", "take full-size stills, and read the frame rate on the weakest device you can reach"),
        ("copy assets/web; the plan's play setting makes the scene walkable", "build a small piece of ground that can be walked on; references/games.md has the rules for the body"),
        ("scripts/play.mjs walks through a web scene with real key presses and reports speed, hiccups and floating feet", "walk through it and watch speed, hiccups and floating feet"),
        ("scripts/effects.mjs switches each effect off and on and shows that it really reaches the picture", "switch each effect off and on, and see that it really reaches the picture"),
        ('"scripts/film.mjs renders the frames" + (" with --loop for a hidden seam" if', '"render the frames one by one" + (" and hide the seam of the loop" if'),
        ("scripts/check_image.py compares film colour with the scene", "compare the film's colours with a still"),
        (" and checks the loop seam", " and look at the seam of the loop"),
    ])


def textures():
    import plan

    t = read("scripts/texture.py")
    words = {k: [{x: e[x] for x in ("say", "set") if x in e} for e in plan.WORDS[k]] for k in ("device", "feel")}
    for e in words["feel"]:
        e["set"] = {k: v for k, v in e.get("set", {}).items() if k in ("age", "wet", "shine")}
    look = "\n\n".join([
        f"WORDS = {pack(words)}\nNO = {plan.NO!r}",
        inspect.getsource(plan.hits),
        inspect.getsource(plan.mask),
        '''def look_of(text):
    """How old, wet and shiny the words ask for."""
    look = {"age": 0.35, "wet": 0.0, "shine": 0.45}
    low = re.sub(r"\\s+", " ", text.lower().replace("\\u2019", "'"))
    low = re.sub(r"\\bdark(?= (?:red|blue|green|brown|gr[ae]y|pink|purple|orange|wood|colou?r|skin)\\b)", "deep", low)
    for _, _, e, negated in hits(mask(low, WORDS["device"], lambda phrase: " " not in phrase), WORDS["feel"]):
        if not negated:
            look.update(e["set"])
    return look
''',
    ])
    return swap(t, "texture.py", [
        ("sys.path.insert(0, str(Path(__file__).resolve().parent))\n", ""),
        ('        from plan import plan\n\n        look = plan(text, output="textures")["look"]\n', "        look = look_of(text)\n"),
        ("def main():\n", look + "\n\ndef main():\n"),
    ])


MADE = "Edit the JSON, not this file."


def guides():
    g = {p.name: p.read_text(encoding="utf8") for p in sorted((ROOT / "references").glob("*.md"))}
    for name in ("plain-words.md", "scenes.md", "techniques.md", "together.md"):
        g[name], n = re.subn(r"Generated from `assets/[^\n]*?" + re.escape(MADE) + r" ?", "", g[name])
        if n != 1:
            sys.exit(f"{name}: the 'Generated from' line has changed")
    edits = {
        "finish.md": [("`lib/samples.js` does 1 to 6, and `film.mjs --samples 12` uses it. On a page that cannot do it, `film.mjs` draws at twice the size instead. In", "Where this cannot be built, draw at twice the size and shrink. In"),
                      ("Try `--quick` first: averaging", "Look at a quick version first: averaging")],
        "games.md": [("**Tested here** means the starter runs it.", "**Tested here** means it ran in our own Three.js scenes."),
                     ("`play.mjs --blank` counts them. ", ""),
                     ("| Walking | `lib/game.js`*, or a library |", "| Walking | write it yourself* or use a library |"),
                     ("; the shader code of the starter does not.", "; web shader code does not.")],
        "light.md": [("The starter's values are in `assets/web/lib/core.js` (`MOODS`).", "")],
        "materials.md": [],
        "motion.md": [("In the starter, particles, dunes", "In our scenes, particles, dunes"), (" (`film.mjs --loop`)", "")],
        "scenes.md": [('```\nnode scripts/effects.mjs assets/web out --gpu high --params "tier=high"\n```\n\n', "")],
        "techniques.md": [("say whether the starter in this skill really runs them", "say whether they ran in our own Three.js scenes"),
                          ("it runs in the starter; no gain", "it ran in our own scenes; no gain")],
        "together.md": [("was checked in the starter of this skill", "was checked in our own Three.js scenes")],
        "water.md": [("The starter prints it: 0.008 m/s with 0.4 m/s in the middle.", "Ours came to 0.008 m/s, with 0.4 m/s in the middle.")],
        "web-and-video.md": [("`capture.mjs` prints the chip name and `--gpu low` tests the weak one.", "Ask WebGL for the chip name (`WEBGL_debug_renderer_info`) and test on the weak one."),
                             ("- The starter lowers its resolution by itself when frames take too long.", "- Let the page lower its resolution by itself when frames take too long."),
                             ('```\nnode scripts/film.mjs assets/web out --seconds 8 --size 1920x1080 --samples 12 --loop --params "plan=plan.json"\n```\n', ""),
                             ("- 12 pictures are averaged into every frame ([finish](finish.md)). Use `--quick` for a first look and check the movement and framing there.", "- Draw every frame by its time, not by the clock, and average about 12 pictures into each ([finish](finish.md)). Check movement and framing in a quick small version first."),
                             ("Test with `check_image.py compare`, using a still from the same moment and tier.", "Compare a film frame with a still from the same moment.")],
    }
    g["techniques.md"] = g["techniques.md"].replace("| yes, in the starter |", "| yes, in our own scenes |")
    for name, pairs in edits.items():
        g[name] = swap(g[name], name, pairs)
    g["games.md"] = between(g["games.md"], "games.md", "## Try it\n", "## Speed\n")
    g["water.md"] = between(g["water.md"], "water.md", "`lib/falls.js` in the starter does all of this", "## Spray", "Follow the paths once, when the page opens; after that only the drawing costs time.\n\n")
    g["motion.md"] = between(g["motion.md"], "motion.md", "`lib/particles.js`: `makeDrift", "Make every frame depend")
    g["web-and-video.md"] = between(g["web-and-video.md"], "web-and-video.md", "## What the starter does and does not do", "Sources: [three.js manual]")
    return g


def check(files):
    """No text may name something that is not in the package."""
    bad = []
    for name, text in files.items():
        if name == "LICENSE.md":  # the same licence as the full edition
            continue
        for m in re.finditer(r"\S*(?:\.mjs|assets/|\blib/|write-docs|check_image|test_plan|test_game|install\.py|AGENTS|README|[Ss]tarter)\S*", text):
            bad.append(f"{name}: {m[0]}")
        for m in re.finditer(r"\b(?:scripts|references)/[\w-]+\.\w+", text):
            if m[0] not in files:
                bad.append(f"{name}: {m[0]}")
        for m in re.finditer(r"\]\(([\w./-]+\.md)[^)]*\)", text):
            if f"references/{m[1]}" not in files:
                bad.append(f"{name}: link to {m[1]}")
    return bad


def main():
    files = {"SKILL.md": read("lite/SKILL.md"), "LICENSE.md": read("LICENSE.md"), "scripts/plan.py": planner(), "scripts/texture.py": textures()}
    files |= {f"references/{k}": v for k, v in guides().items()}
    files = {k: v.replace("\r\n", "\n") for k, v in files.items()}
    files = {k: re.sub(r"\n{3,}", "\n\n", v) if k.endswith(".md") else v for k, v in files.items()}
    if bad := check(files):
        sys.exit("These are not in Lite:\n" + "\n".join(bad))
    shutil.rmtree(OUT, ignore_errors=True)
    for k, v in files.items():
        f = OUT / k
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(v, encoding="utf8", newline="\n")
    z = ROOT / "out/realistic-modeling-lite.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as pack_:
        for k, v in files.items():
            pack_.writestr(zipfile.ZipInfo(k, (2026, 1, 1, 0, 0, 0)), v.encode("utf8"), zipfile.ZIP_DEFLATED)
    print(f"{z}: {len(files)} files, {z.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
