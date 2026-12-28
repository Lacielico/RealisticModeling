#!/usr/bin/env python3
"""Checks that everyday sentences lead to the right plan. Run after editing words.json: python scripts/test_plan.py"""

import sys

sys.dont_write_bytecode = True
from plan import BY, LINKS, MAP, SCENE, WORDS, plan

# sentence -> values that must hold; "+x" means the technique must be used, "-x" that it must not
CASES = {
    "a cozy rainy cafe background for my bakery site, must run on phones": dict(
        subject="interior", output="background", how="film-loop", light="cozy", weather="rain", t="+wetness +lantern"
    ),
    "make my 3d perfume bottle look expensive, not so fake, for a tiktok video": dict(
        subject="product", output="video", how="film", light="studio", t="+clearcoat +contact +dof"
    ),
    "seamless old mossy stone wall texture for my game": dict(subject="texture", output="textures", age=0.75, t="+edgewear -dof"),
    "website with a lake at sunset, trees and wind, customers open it on their phone": dict(
        subject="water", output="web", device="low", how="film-with-live", light="golden", t="+waves +trees +wind"
    ),
    "video of a palace at night with lanterns, foggy": dict(
        subject="building", output="video", light="night", weather="fog", t="+grammar +lantern +volumetric"
    ),
    "silk curtain background, not shiny": dict(subject="fabric", output="background", shine=0.15, t="+sheen -clearcoat"),
    "latar belakang danau saat senja untuk website, jangan mengkilap": dict(
        subject="water", output="background", light="golden", shine=0.15
    ),
    "phone product shot white background": dict(subject="product", output="image", light="studio"),
    "gaming pc interactive forest, sun rays": dict(
        subject="plants", output="web", device="high", how="live", t="+volumetric +trees"
    ),
    "concrete wall": dict(subject="texture", output="textures"),
    "a poster of a snowy mountain": dict(subject="landscape", output="image", weather="snow", t="+erosion -wind"),
    "video of a wet street at night with neon": dict(subject="building", output="video", light="night", t="+wetness"),
    "website with 3d car": dict(subject="product", output="web", how="live", t="+clearcoat +contact"),
    "my scene looks like plastic and flat": dict(t="+imperfection +sss +ao"),
    "koi pond, but no fish please, just calm water": dict(subject="water", wind=0.18, t="-creatures"),
    "picture of a quiet snowy mountain in the morning": dict(subject="landscape", output="image", weather="snow", light="golden"),
    "show my coffee mug on a white background, people can turn it": dict(
        subject="product", output="web", how="live", light="studio"
    ),
    "dark red velvet cloth background for a luxury brand": dict(subject="fabric", output="background", light="studio"),
    "a rowing boat on a calm lake at blue hour": dict(
        subject="water", light="bluehour", t="+buoyancy +ripplesim +bluehour +complementary -flowmap -spray -caustics"
    ),
    "video of a waterfall in the jungle": dict(
        subject="water", output="video", t="+cliff +fallingwater +flowmap +spray +caustics +trees +sss"
    ),
    "river with fish and flowers on the bank": dict(
        subject="water", t="+flowmap +spine +creatures +particles -fallingwater -cliff"
    ),
    "white curtains blowing in a hotel room": dict(subject="interior", t="+clothsim -flowmap"),
    "picture of a paper wedding invitation with a gold wax seal": dict(subject="product", t="+detailnormal +contact -water"),
    "wedding invitation website with a river and a boat": dict(subject="water", output="web", t="+flowmap +buoyancy"),
    "perahu di sungai saat senja": dict(subject="water", light="golden", t="+flowmap +buoyancy +complementary"),
    "brushed brass lamp on a white background": dict(subject="product", light="studio", t="+anisotropy -complementary"),
    "silk scarf video": dict(output="video", t="+anisotropy +sheen"),
    "mountains without water": dict(subject="landscape", t="+erosion -water -ripplesim"),
    "website background with floating glowing particles and dust": dict(
        subject="particles", output="background", t="+particlefield +particleblur -trees -sheen"
    ),
    "3d particle galaxy hero section, gaming pc": dict(subject="particles", device="high", how="live", t="+particlefield"),
    "gold particles around a perfume bottle": dict(subject="product", t="+absorption +particlefield +particleblur"),
    "desert dunes landscape website background": dict(subject="landscape", t="+dunes +particles +aerial -trees -erosion"),
    "snowy mountain village at night": dict(subject="landscape", weather="snow", light="night", t="+snowpack +erosion +lantern"),
    "a perfume bottle on a stone table": dict(subject="product", t="+absorption +contact"),
    "a realistic forest game people can walk around in, on phones": dict(
        output="game", how="play", device="low", play="walk", t="+grounding +frametime +readable +warmup -dof"
    ),
    "open world game with mountains in unreal, gaming pc": dict(
        output="game", device="high", engine="Unreal", t="+streaming +upscale +impostor -motionblur"
    ),
    "dark dungeon game with many torches in godot, strong computer": dict(
        output="game", engine="Godot", light="night", t="+manylights +probes -cascades"
    ),
    "a trailer video for my game": dict(output="video", how="film", t="+manysamples +motionblur -grounding"),
    "my scene looks like a game, make it more real": dict(output="web", t="-grounding"),
    "a website where I can turn a watch": dict(output="web", subject="product", t="-grounding -manysamples"),
    "a clean modern living room without clutter": dict(subject="interior", t="-decals -edgewear"),
}


def main():
    for group in ("feel", "subject"):
        for e in WORDS[group]:
            for t in e.get("add", []) + e.get("drop", []) + e.get("use", []):
                assert t in BY, f"unknown technique {t}"
    for x in LINKS:
        assert x["a"] in BY and x["b"] in BY and x["kind"] in ("first", "multiplies", "conflicts"), x
        assert set(x["for"]) <= {"film", "web", "game"} and x["why"] and x["proof"], x
    assert len({(x["a"], x["b"]) for x in LINKS}) == len(LINKS), "the same pair twice"
    for s in MAP["scenes"]:
        for t in s["need"] + s["maybe"] + list(s["missing"]) + list(s.get("when", {})):
            assert t in BY, f"scene {s['id']}: unknown technique {t}"
        assert all(i in SCENE for i in s.get("with", [])), s["id"]
        assert not [t for t in s["need"] if t not in s["missing"]], f"{s['id']}: say what is lost"
    bad = 0
    for text, want in CASES.items():
        p = plan(text)
        flat = {**p, **p["look"]}
        wrong = [f"{k}: wanted {v}, got {flat.get(k)}" for k, v in want.items() if k != "t" and flat.get(k) != v]
        wrong += [f"{t}" for t in want.get("t", "").split() if (t[1:] in p["techniques"]) != (t[0] == "+")]
        print("ok  " if not wrong else "FAIL", text, "" if not wrong else wrong)
        bad += bool(wrong)
    print(f"{len(CASES) - bad} of {len(CASES)} sentences understood")
    sys.exit(bool(bad))


if __name__ == "__main__":
    main()
