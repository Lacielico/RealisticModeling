#!/usr/bin/env python3
"""Turn an everyday request into a realism plan. No installs needed.

python plan.py "a cozy rainy cafe background for my site, must run on phones"
python plan.py "..." --json plan.json          also save it for the web starter
python plan.py "..." --output video --device low   override a guess
python plan.py --words | --write-docs          list the dictionary / rebuild the generated guides
"""

import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORDS = json.loads((ROOT / "assets/words.json").read_text(encoding="utf8"))
TECH = json.loads((ROOT / "assets/techniques.json").read_text(encoding="utf8"))["techniques"]
BY = {t["id"]: t for t in TECH}
MAP = json.loads((ROOT / "assets/scenes.json").read_text(encoding="utf8"))
LINKS = json.loads((ROOT / "assets/links.json").read_text(encoding="utf8"))["links"]
SCENE = {s["id"]: s for s in MAP["scenes"]}

ALWAYS = ["pbr", "imperfection", "fresnel", "gi", "ao", "tonemap", "color", "taa", "bluenoise", "finish"]
SURFACE_ONLY = {
    "pbr",
    "imperfection",
    "edgewear",
    "hextile",
    "detailnormal",
    "wetness",
    "reactiondiffusion",
    "ao",
    "color",
    "fresnel",
    "clearcoat",
    "sheen",
    "anisotropy",
    "thinfilm",
    "photoscan",
    "triplanar",
}
MOVING = {"wind", "creatures", "particles", "particlefield", "particleblur", "motionblur", "waves"}
# Frame budgets: how many cost points of techniques run live, and hard limits worth checking against.
BUDGET = {
    "low": {
        "points": 12,
        "limits": "1M triangles, 100 draw calls, 1 shadow map at 1024, pixel ratio at most 1.5, 30 fps minimum",
    },
    "high": {"points": 34, "limits": "5M triangles, 400 draw calls, shadows at 2048-4096, pixel ratio at most 2, 60 fps"},
    "film": {"points": 999, "limits": "no live limit; keep one frame under about 2 s so test renders stay quick"},
}
GAME = ["frametime", "warmup", "grounding", "readable"]  # every game needs these before anything pretty
ENGINES = {"unity": "Unity", "unreal": "Unreal", "godot": "Godot"}
NO = r"(?<![\w-])(?:not|no|without|never|don't|dont|avoid|less|jangan|tanpa|tidak)"
LIGHT = {
    "golden": "low warm sun, long soft shadows, hazy air",
    "day": "high clear sun, blue sky fill",
    "overcast": "soft grey-white sky, almost no shadow edge",
    "dusk": "sun just setting, warm lamps just on",
    "bluehour": "sun gone, deep blue sky, one warm band at the horizon, warm lamps",
    "night": "dark blue fill, small pools of lamp light",
    "cozy": "dim room, warm lamps, soft falloff",
    "studio": "large soft lights, plain backdrop, true colours",
}


def hits(text, entries):
    """Whole-phrase matches as (start, end, entry). Longer phrases claim their words first, so 'not shiny' beats 'shiny'."""
    found, taken = [], [False] * len(text)
    phrases = sorted(((p.lower(), e) for e in entries for p in e["say"]), key=lambda x: -len(x[0]))
    for phrase, entry in phrases:
        for m in re.finditer(r"(?<![\w-])" + re.escape(phrase) + r"(?![\w-])", text):
            if any(taken[m.start() : m.end()]):
                continue
            taken[m.start() : m.end()] = [True] * (m.end() - m.start())
            before = text[: m.start()]
            negated = bool(re.search(NO + r"(?:\s+(?:too|so|very|any|a|the|look|be|terlalu))*\s+$", before))
            found.append((m.start(), phrase, entry, negated))
    return sorted(found, key=lambda x: x[0])


def mask(text, entries, keep=lambda phrase: False):
    """Blank out phrases that were already understood, so 'white background' is not also read as 'background'."""
    for start, phrase, _, _ in hits(text, entries):
        if not keep(phrase):
            text = text[:start] + "." * len(phrase) + text[start + len(phrase) :]
    return text


def cost(tech, tier):
    """The low settings are lighter versions of the same thing, so medium techniques count as light there."""
    c = BY[tech]["cost"]
    return 0 if tier == "low" and BY[tech]["low"].startswith("skip") else 1 if tier == "low" and c == 2 else c


def scenes_in(low, subject, output, light, also):
    """Which kinds of scene are named, plus the usual ones for this subject and light. River also brings the still-water list, and so on."""
    if output == "textures":
        return [], set(), {}
    # "phone product shot" and "gold logo" have scene words too, but a refused one ("no water") must not come back
    found = hits(low, MAP["scenes"])
    refused = {e["id"] for _, _, e, no in found if no}
    said = {}
    for _, phrase, e, no in found:
        if not no:
            said.setdefault(e["id"], set()).add(phrase)
    ids, queue = [], list(said)
    outdoors = {"landscape", "water", "plants", "building"} & {subject, *also}
    if not any(k in said for k in ("still-water", "river", "waterfall", "sea", "boat")) or subject != "water":
        queue += MAP["defaults"].get(subject, [])
    if outdoors or subject == "interior" and light == "bluehour":
        queue += MAP["defaults"].get(light, [])
    while queue:
        i = queue.pop(0)
        if i not in ids and i not in refused:
            ids.append(i)
            queue += SCENE[i].get("with", [])
    clash = {x for i in ids for x in SCENE[i].get("without", [])} - set(
        said
    )  # no forest in the desert, unless they asked for one
    ids = [i for i in ids if i not in clash]
    return sorted(ids, key=lambda i: list(SCENE).index(i)), refused, said


def needs(ids, said):
    out = []
    for i in ids:
        out += SCENE[i]["need"] + [t for t, words in SCENE[i].get("when", {}).items() if said.get(i, set()) & set(words)]
    return list(dict.fromkeys(out))


def plan(text, subject=None, output=None, device=None):
    low = re.sub(r"\s+", " ", text.lower().replace("\u2019", "'"))
    low = re.sub(
        r"\bdark(?= (?:red|blue|green|brown|gr[ae]y|pink|purple|orange|wood|colou?r|skin)\b)", "deep", low
    )  # a colour, not the night
    understood, guessed, add, drop, extra = [], [], [], set(), {}

    # "on their phone" is where it is seen; "a phone on a table" is the thing being shown.
    seen_on = re.sub(
        r"\b(on|from|using|with|for)( (?:my|their|a|the|any|every|all|our|old))? (phones?|tablets?)\b", r"\1 mobile", low
    )
    thing = re.sub(r"\b(?:mobile|phones)\b", ".", seen_on)
    place = re.sub(r"\bphone\b", ".", seen_on)
    several = lambda phrase: " " not in phrase
    subs = [h for h in hits(mask(thing, WORDS["device"], several), WORDS["subject"]) if not h[3]]
    outs = [h for h in hits(mask(low, WORDS["feel"], several), WORDS["output"]) if not h[3]]
    devs = [h for h in hits(place, WORDS["device"]) if not h[3]]

    # Output first: words such as "texture" name both a subject and an output.
    order = ["textures", "video", "background", "image", "game", "web"]
    if not output:
        ids = [h[2]["id"] for h in outs]
        output = next((o for o in order if o in ids), None)
        # "a website with a stone texture" asks for the scene; "seamless" or "tileable" always asks for files
        if output == "textures" and not re.search(r"\b(seamless|tileable|normal map|pbr maps|texture (?:set|pack))\b", low):
            output = next((o for o in order[1:] if o in ids), output)
        if not output and subs and all(h[2]["id"] == "texture" for h in subs):
            output = "textures"
        if not output:
            output = "web"
            guessed.append("output: assumed a live web page")
    # The main subject is the first real thing named; a surface word only wins when nothing else is named.
    names = [h[2]["id"] for h in subs]
    if not subject:
        real = [n for n in names if n != "texture"]
        if real and real[0] == "fabric" and "interior" in real:
            real = ["interior"]  # curtains in a room: show the room
        if len(set(real)) > 1:
            real = [
                n for n in real if n != "particles"
            ]  # "particles around a bottle": show the bottle, with particles in the air
        subject = "texture" if output == "textures" else (real or names or [None])[0]
        if not subject:
            if re.search(
                r"\b(?:my|this|the|our) (?:\w+ )?(?:scene|site|website|page|model|render|project|game)\b|\b(?:it|this) (?:looks?|feels?)\b|\bmake it\b",
                low,
            ):
                guessed.append(
                    "this sounds like existing work: open it first, take full-size stills, and use its real subject and output instead of the guesses here"
                )
            hint = next((e["subject"] for _, _, e, no in hits(low, MAP["scenes"]) if not no and "subject" in e), None)
            subject = hint or ("fabric" if output == "background" else "landscape")
            if not hint:
                guessed.append(f"subject: nothing clear was named, assumed {subject}")
    also = [n for n in dict.fromkeys(names) if n != subject and n != "texture"]

    want_device = [h[2]["id"] for h in devs]
    if not device:
        device = "high" if "high" in want_device else "low"
        if not want_device and output in ("web", "background", "game"):
            guessed.append("device: assumed phones and ordinary laptops must cope")

    for _, phrase, e, negated in hits(mask(low, WORDS["device"], several), WORDS["feel"]):
        if negated:
            drop.update(set(e.get("add", [])) - set(ALWAYS))
            understood.append((f"no {phrase}", "leave this out: " + e["means"]))
            continue
        understood.append((phrase, e["means"]))
        add += e.get("add", [])
        drop.update(e.get("drop", []))
        for k, v in e.get("set", {}).items():
            # cozy, night and studio are deliberate; a general mood word must not overwrite them
            if k == "light" and extra.get("light") in ("cozy", "night", "studio") and v not in ("cozy", "night", "studio"):
                continue
            extra[k] = v
    look = {
        "light": {"product": "studio", "interior": "day", "texture": "studio", "fabric": "studio", "particles": "night"}.get(
            subject, "golden"
        ),
        "weather": "clear",
        "age": 0.35,
        "wet": 0.0,
        "wind": 0.35,
        "shine": 0.45,
        "contrast": 0.5,
        **extra,
    }
    if "light" not in extra:
        guessed.append(f"light: assumed {LIGHT[look['light']]}")

    ids, _, said = scenes_in(low, subject, output, look["light"], also)
    must = [t for t in needs(ids, said) if t not in drop]
    use = list(ALWAYS)
    for s in [subject] + also:
        use += next(e["use"] for e in WORDS["subject"] if e["id"] == s)
    use = [t for t in dict.fromkeys(use + must + add) if t not in drop]
    if "desert" in ids and "forest" not in ids:
        use = [t for t in use if t not in ("trees", "instancing", "erosion", "sss", "triplanar", "wind") or t in must]
    if subject == "particles":
        use = [t for t in use if t not in ("ao", "gi", "pbr", "fresnel", "imperfection")]  # nothing solid to light
    if output == "textures":
        use = [t for t in use if t in SURFACE_ONLY]
    if output == "image":
        use = [t for t in use if t not in MOVING or t == "waves"]
    if look["light"] not in ("golden", "day") and "caustics" in use:
        use.remove("caustics")  # they are focused sunlight
    if look.get("exactColour") and "complementary" in use:
        use.remove("complementary")
    if output == "game":
        outside = subject in ("landscape", "water", "plants", "building") or "landscape" in also
        use = [
            t for t in use if t not in ("dof", "motionblur", "taa", "finish")
        ]  # they hide what the player looks for; upscaling smooths edges
        use += ["upscale", "probes", "culling", "overdraw"] + (["impostor", "cascades"] if outside else [])
        use += ["manylights"] if look["light"] in ("night", "bluehour", "cozy") else []
        use += ["streaming"] if re.search(r"\b(open world|huge|endless|large world|big world)\b", low) else []
        use = [t for t in dict.fromkeys(GAME + use) if t not in drop]
    if output == "video" and "motionblur" not in use:
        use.append("motionblur")
    if output in ("video", "image", "background"):
        use.append("manysamples")
    if output == "background" and "dof" in use:
        use.remove("dof")
    if output != "textures" and "golden" not in use:
        use.append("golden")  # the light-mood step, whichever mood was chosen

    # Decide how it is made. A weak device cannot run a rich scene live, but it can always play a film of it.
    weight = sum(BY[t]["cost"] for t in use)
    rich = weight > 16
    if output in ("video", "image"):
        how, tier = "film", "film"
    elif output == "game":
        how, tier = "play", device
    elif output == "textures":
        how, tier = "files", "film"
    elif output == "background":
        how, tier = ("film-loop", "film") if rich or device == "low" else ("live", device)
    elif device == "low" and rich and subject != "product":  # one object is light enough to turn live anywhere
        how, tier = "film-with-live", "film"
    else:
        how, tier = "live", device

    used, left, cut = [], BUDGET[tier]["points"], []
    rank = {t: i for i, t in enumerate((GAME if output == "game" else []) + ALWAYS + add + must + use)}
    for t in sorted(use, key=lambda t: rank[t]):
        c = cost(t, tier)
        if c <= left and not (tier != "film" and BY[t][tier].startswith("skip")):
            left -= c
            used.append(t)
        else:
            cut.append(t)
    used.sort(key=lambda t: use.index(t))
    return {
        "request": text,
        "subject": subject,
        "also": also,
        "output": output,
        "device": device,
        "how": how,
        "tier": tier,
        "look": look,
        "scenes": ids,
        "must_have": [t for t in must if t in used],
        "techniques": used,
        "baked_or_skipped": cut,
        **({"play": "walk"} if how == "play" and subject in ("landscape", "water", "plants") else {}),
        **({"engine": e} if (e := next((v for k, v in ENGINES.items() if re.search(rf"\b{k}\b", low)), None)) else {}),
        "limits": BUDGET["low" if how in ("film-loop", "film-with-live") else tier]["limits"],
        "understood": understood,
        "guessed": guessed,
        "seed": sum(map(ord, text)) % 9973,
    }


HOW = {
    "film": "Render it frame by frame at full quality, then encode. Speed does not matter, so use the best settings.",
    "film-loop": "Render a perfect loop once at full quality and play it as a video. Phones then show the same picture as a strong PC.",
    "film-with-live": "Play a pre-rendered HD film on phones and ordinary laptops, and run live 3D only on strong graphics cards. This scene is too heavy to run live everywhere.",
    "live": "Run it live in the browser within the limits below.",
    "play": "Run it live as a game. Steady speed and seeing clearly come before beauty; add effects only while the frame budget holds.",
    "files": "Make image files: colour, normal, roughness, height, occlusion and metalness.",
}


def steps(p):
    if p["output"] == "textures":
        return [
            "scripts/texture.py makes the set and a lit preview",
            "scripts/texture.py --check tests the seams and value ranges",
            "look at the preview and the 2x2 tiled view at full size",
        ]
    s = [
        "copy assets/web and adapt it, or build in the user's own project",
        "scripts/capture.mjs takes full-size stills and reads the frame rate and graphics chip",
    ]
    if p["how"] == "play":
        first = (
            "copy assets/web; the plan's play setting makes the scene walkable"
            if p.get("play")
            else "build one small room or corner that can be played"
        )
        if p.get("engine"):
            first = f"build in {p['engine']} with its own features; references/games.md has the names"
        return [
            first,
            "make moving, stopping and seeing work with plain grey shapes",
            "set the frame budget from references/games.md and measure on the weakest device: average, slowest 1 in 100, worst",
            "add light and materials, then effects one at a time, and measure after each",
            "scripts/play.mjs walks through a web scene with real key presses and reports speed, hiccups and floating feet",
            "check in greyscale and in the darkest place that the important things still stand out",
        ]
    if p["must_have"]:
        s.append("scripts/effects.mjs switches each effect off and on and shows that it really reaches the picture")
    if p["how"] in ("film", "film-loop", "film-with-live"):
        s += [
            "scripts/film.mjs renders the frames" + (" with --loop for a hidden seam" if p["how"] != "film" else ""),
            "scripts/check_image.py compares film colour with the scene"
            + (" and checks the loop seam" if p["how"] != "film" else ""),
        ]
    return s + ["fix the biggest visible problem, then repeat from the stills"]


def together(p):
    """The links that matter for this plan: conflicts first, then what must come first, then what strengthens what."""
    world = "game" if p["how"] == "play" else "film" if p["tier"] == "film" else "web"
    use = set(p["techniques"])
    found = [x for x in LINKS if world in x["for"] and {x["a"], x["b"]} <= use]
    return sorted(found, key=lambda x: ("conflicts", "first", "multiplies").index(x["kind"]))[:9]


SAY = {"first": "before", "multiplies": "strengthens", "conflicts": "fights with"}


def show(p):
    subj = next(e["means"] for e in WORDS["subject"] if e["id"] == p["subject"])
    out = next(e["means"] for e in WORDS["output"] if e["id"] == p["output"])
    L = [
        "# Plan",
        "",
        "## What I understood",
        f"- Making: {subj}" + (f", with {', '.join(p['also'])}" if p["also"] else "") + f". Result: {out}.",
    ]
    L += [f'- "{a}" -> {b}' for a, b in p["understood"]]
    L += [f"- Guess, {g}" for g in p["guessed"]]
    k = p["look"]
    L += [
        "",
        "## How it will be made",
        HOW[p["how"]],
        f"Light: {LIGHT[k['light']]}. Weather: {k['weather']}. Age {k['age']}, wet {k['wet']}, wind {k['wind']}, shine {k['shine']}, contrast {k['contrast']} (0 to 1).",
        f"Limits on the viewer's device: {p['limits']}.",
    ]
    L += ["", "## Techniques and settings", "| What it does for the picture | Technique | Setting | Guide |", "|---|---|---|---|"]
    L += [f"| {BY[t]['name']} | {BY[t]['tech']} | {BY[t][p['tier']]} | references/{BY[t]['read']}.md |" for t in p["techniques"]]
    links = together(p)
    if links:
        L += ["", "## How these work together"]
        L += [
            f"- {BY[x['a']]['name']} {SAY[x['kind']]} {BY[x['b']]['name'][0].lower() + BY[x['b']]['name'][1:]}: {x['why']}."
            for x in links
        ]
        L += ["", "More in references/together.md."]
    if p["scenes"]:
        L += [
            "",
            "## Check that these are really visible",
            "Scene types: " + ", ".join(SCENE[i]["name"].split(":")[0].lower() for i in p["scenes"]) + ".",
        ]
        L += ["If one is missing, the picture shows it:", "", "| Must be there | Without it |", "|---|---|"]
        for t in p["must_have"]:
            why = next((SCENE[i]["missing"][t] for i in reversed(p["scenes"]) if t in SCENE[i].get("missing", {})), "")
            L.append(f"| {BY[t]['name']} | {why} |")
        extra = [t for i in p["scenes"] for t in SCENE[i]["maybe"] if t not in p["techniques"]]
        if extra:
            L += [
                "",
                "Nice to have, if asked or if there is time: "
                + ", ".join(BY[t]["name"].lower() for t in dict.fromkeys(extra))
                + ".",
            ]
    if p["baked_or_skipped"]:
        L += [
            "",
            "Bake these or leave them out, they do not fit the frame budget: "
            + ", ".join(BY[t]["name"].lower() for t in p["baked_or_skipped"])
            + ".",
        ]
    L += ["", "## Steps"] + [f"{i}. {s}" for i, s in enumerate(steps(p), 1)]
    return "\n".join(L)


def docs():
    L = [
        "# Everyday words",
        "",
        "Generated from `assets/words.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.",
        "",
        "Use this when the script cannot run, or when a word is missing: pick the closest meaning. For other languages, translate first.",
        "",
        "## Look and feel",
        "",
        "| When someone says | Do this | Techniques |",
        "|---|---|---|",
    ]
    for e in WORDS["feel"]:
        L.append(
            f"| {', '.join(e['say'][:7])} | {e['means']} | {', '.join([BY[t]['tech'] for t in e.get('add', [])] + ['drop ' + BY[t]['tech'] for t in e.get('drop', [])]) or '(light only)'} |"
        )
    for key, title in (
        ("subject", "What is being made"),
        ("output", "What they want to get"),
        ("device", "Where it will be seen"),
    ):
        L += ["", f"## {title}", "", "| Words | Meaning |", "|---|---|"] + [
            f"| {', '.join(e['say'][:12])} | {e['means']} |" for e in WORDS[key]
        ]
    (ROOT / "references/plain-words.md").write_text("\n".join(L) + "\n", encoding="utf8", newline="\n")
    L = [
        "# All techniques",
        "",
        "Generated from `assets/techniques.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.",
        "",
        "Cost per frame when live: 0 free or baked, 1 light, 2 medium, 3 heavy. These are rough ranks for budgeting, not measurements.",
        "",
    ]
    for g, title in (
        ("shapes", "Shapes"),
        ("materials", "Materials"),
        ("light", "Light"),
        ("water", "Water"),
        ("motion", "Movement"),
        ("finish", "Camera and finish"),
        ("web-and-video", "Speed"),
        ("games", "Games"),
    ):
        L += [
            f"## {title}",
            "",
            "| Technique | What it does | When | Cost | Phone / laptop | Strong PC | Film | Source |",
            "|---|---|---|---|---|---|---|---|",
        ]
        L += [
            f"| **{t['tech']}** | {t['does']} | {t['when']} | {t['cost']} | {t['low']} | {t['high']} | {t['film']} | [link]({t['src']}) |"
            for t in TECH
            if t["read"] == g
        ] + [""]
    L += [
        "## Tested or not",
        "",
        'These newer entries say whether the starter in this skill really runs them. "no" means: taken from the linked source, not tried here.',
        "",
    ]
    L += ["| Technique | Tested here |", "|---|---|"] + [f"| {t['tech']} | {t['tested']} |" for t in TECH if "tested" in t] + [""]
    (ROOT / "references/techniques.md").write_text("\n".join(L), encoding="utf8", newline="\n")


def link_docs():
    L = [
        "# How techniques work together",
        "",
        "Generated from `assets/links.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file. `plan.py` prints the lines that matter for one request.",
        "",
        "## Choose the road first",
        "",
        "Ask whether people will see a rendered film or live drawing. It decides which techniques you can afford, so settle it before building.",
        "",
        "| | Film or loop | Live web page | Game |",
        "|---|---|---|---|",
        "| Time for one frame | seconds | about 16 ms, often on a phone | 16 or 33 ms, shared with the game itself |",
        "| Smooth edges | 12-16 averaged samples | 4x MSAA | upscaling from the engine, or MSAA |",
        "| Soft shadows | one point on the sun per sample | filtered shadow picture | cascades, few lamps with shadows |",
        "| Bounced light | baked, or path traced | baked, or sky plus ground colour | probes, or the engine's own system |",
        "| Focus and motion blur | from the samples | focus only on products | off, or the player's choice |",
        "| See-through layers | as many as needed | few, small | strict limit |",
        "| Movement | depends only on the time, so it can loop | the same | fixed steps, depends on the player |",
        "| Judge by | full-size stills, then the film | stills, plus speed on a weak chip | playing: slowest 1 in 100 frames, and can I see it? |",
        "",
        "## Order of work",
        "",
        "sizes and outlines, camera, light, materials, contact, air, movement, finish. In a game: moving and seeing with grey shapes first, then the same list, measuring after each step.",
        "",
        "Framing beats detail: give every view one thing near, one subject and one far outline. An empty middle, such as open water, needs an island, a lamp or a hanging branch, not more ripples.",
        "",
    ]
    for kind, title, head in (
        ("first", "What must come first", "First | Then"),
        ("multiplies", "What makes something else stronger", "This | Strengthens"),
        ("conflicts", "What fights, and what to do", "This | Against"),
    ):
        L += [f"## {title}", "", f"| {head} | Why | For | Known from |", "|---|---|---|---|---|"]
        L += [
            f"| {BY[x['a']]['tech']} | {BY[x['b']]['tech']} | {x['why']} | {', '.join(x['for'])} | {x['proof']} |"
            for x in LINKS
            if x["kind"] == kind
        ] + [""]
    L += [
        '"Tested here" was checked in the starter of this skill. "Seen in a finished film" was judged on full-size pictures of another project. "Source" is in the link of the technique. "Reasoned" is sensible but nobody tested it here.',
        "",
    ]
    (ROOT / "references/together.md").write_text("\n".join(L), encoding="utf8", newline="\n")


def scene_docs():
    L = [
        "# What each kind of scene needs",
        "",
        "Generated from `assets/scenes.json` by `python scripts/plan.py --write-docs`. Edit the JSON, not this file.",
        "",
        "`plan.py` picks these by itself from the words in the request. Use this list by hand when the scene has more in it than the words said: find every type that is in the picture, and add up their lists.",
        "",
        "| If the picture has | Always | Often |",
        "|---|---|---|",
    ]
    tech = lambda ids: ", ".join(BY[t]["tech"] for t in ids)
    for s in SCENE.values():
        extra = "".join(f"; {BY[t]['tech']} for {', '.join(w[:4])}" for t, w in s.get("when", {}).items())
        base = f"all of {' and '.join(SCENE[i]['name'].split(':')[0].lower() for i in s['with'])}, plus " if s.get("with") else ""
        L.append(f"| **{s['name']}** | {base}{tech(s['need'])}{extra} | {tech(s['maybe'])} |")
    L += ["", "## What it looks like when one is missing", ""]
    for s in SCENE.values():
        L += [f"**{s['name']}**", ""] + [f"- {BY[t]['tech']}: {why}." for t, why in s["missing"].items()] + [""]
    L += [
        "## Check that each effect really shows",
        "",
        "An effect can be in the code and still not reach the picture. Switch one off, compare with the full picture, and count changed pixels:",
        "",
        "```",
        'node scripts/effects.mjs assets/web out --gpu high --params "tier=high"',
        "```",
        "",
        "1. First draw the same moment twice. The two must differ by 0 %. If not, something uses the clock or random numbers, and the numbers below mean nothing.",
        "2. Count water effects inside the water area only. Counted over the whole picture, a good effect in a small pond looks like nothing.",
        "3. Never let the test share a picture or array with the real one. Clearing a shared copy blanks the real map, and the effect then looks broken.",
        "4. Look at the still as well. The count says that something changed, not that it looks right.",
        "",
        "Numbers from one finished river scene with a waterfall, over eight camera places, as a guide to size: water filled 25 to 38 % of the picture. Of the water, reflection changed 91 to 97 %, ripples 12 to 45 %, the current 12 to 71 % and fish 3 to 6 %. Spray changed about 3 % of the whole picture beside the fall. Close to 0 % means the effect is hidden, too weak or not connected.",
        "",
        "Not measured: caustics and translucency on their own in that scene, and the time each effect costs. The cost column in [all techniques](techniques.md) is a rough rank. Time them on your own device before calling one cheap. One comparison, one run each: a finished waterfall view took 8.0 ms a frame with falling water and a stepped cliff, and 7.5 ms with a flat sheet, at 1920 x 1080 on an RTX 4070 laptop.",
        "",
    ]
    (ROOT / "references/scenes.md").write_text("\n".join(L), encoding="utf8", newline="\n")


def main():
    sys.stdout.reconfigure(encoding="utf8")
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("request", nargs="*")
    a.add_argument("--json")
    a.add_argument("--words", action="store_true")
    a.add_argument("--write-docs", action="store_true")
    a.add_argument("--subject", choices=[e["id"] for e in WORDS["subject"]])
    a.add_argument("--output", choices=[e["id"] for e in WORDS["output"]])
    a.add_argument("--device", choices=["low", "high"])
    o = a.parse_args()
    if o.write_docs:
        docs()
        scene_docs()
        link_docs()
        print("wrote references/plain-words.md, techniques.md, scenes.md and together.md")
        return
    if o.words:
        for e in WORDS["feel"]:
            print(f"{', '.join(e['say'][:6]):70.70} -> {e['means']}")
        return
    if not o.request:
        a.error("say what you want to make, in your own words")
    p = plan(" ".join(o.request), o.subject, o.output, o.device)
    print(show(p))
    if o.json:
        Path(o.json).write_text(json.dumps(p, indent=1, ensure_ascii=False), encoding="utf8")
        print(f"\nSaved {o.json}")


if __name__ == "__main__":
    main()
