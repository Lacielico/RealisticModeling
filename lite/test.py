#!/usr/bin/env python3
"""Checks the built Lite zip: each script alone in an empty folder must give the same answers as the full edition. Run: python lite/test.py
Halves that can run side by side: python lite/test.py plan, python lite/test.py texture"""

import json, subprocess, sys, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from plan import WORDS, plan
from test_plan import CASES

bad = []
part = sys.argv[1] if len(sys.argv) > 1 else "all"


def say(ok, text):
    print("ok  " if ok else "FAIL", text, flush=True)
    ok or bad.append(text)


def run(script, *args, cwd):
    # -I: no other folder is searched, so nothing outside can help the script
    return subprocess.run([sys.executable, "-I", "-B", str(script), *args], cwd=cwd, capture_output=True, text=True, encoding="utf8")


with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(ROOT / "out/realistic-modeling-lite.zip") as z:
    say(z.testzip() is None and "SKILL.md" in z.namelist(), f"the zip opens, SKILL.md at the top, {len(z.namelist())} files")
    alone, work = {}, Path(tmp, "work")
    work.mkdir()
    for name in ("plan", "texture"):
        d = Path(tmp, name)
        d.mkdir()
        alone[name] = d / f"{name}.py"
        alone[name].write_bytes(z.read(f"scripts/{name}.py"))

    # one clean process that can see only the lone script, asked many things
    ask = "import json,runpy,sys; m=runpy.run_path(sys.argv[1]); print(json.dumps([eval(sys.argv[2],m,{'t':t}) for t in json.load(sys.stdin)]))"

    def many(script, what, texts):
        r = subprocess.run([sys.executable, "-I", "-B", "-c", ask, str(script), what], cwd=work, input=json.dumps(texts), capture_output=True, text=True, encoding="utf8")
        return json.loads(r.stdout) if r.returncode == 0 else sys.exit(r.stderr)

    if part in ("all", "plan"):
        texts = list(CASES)
        got = many(alone["plan"], "[plan(t), show(plan(t))]", texts)
        same = [t for t, (p, _) in zip(texts, got) if p == json.loads(json.dumps(plan(t)))]
        say(len(same) == len(CASES), f"planner alone: {len(same)} of {len(CASES)} sentences give the full edition's plan")
        leaks = [t for t, (_, answer) in zip(texts, got) if any(x in answer for x in (".mjs", "assets/", "check_image", "starter"))]
        say(not leaks, f"its answers name no missing tool {leaks[:2]}")
        r = run(alone["plan"], texts[0], "--json", "plan.json", cwd=work)
        say(r.returncode == 0 and (work / "plan.json").exists(), f"planner alone, from the command line, with --json {r.stderr[-200:]}")
        say(run(alone["plan"], "--words", cwd=work).returncode == 0, "planner alone: --words")
    if part == "plan":
        jobs = []
    else:
        words = list(dict.fromkeys(s for e in WORDS["feel"] for s in e["say"]))
        texts = [f"{a} stone wall" for a in words] + [f"not too {a} brick, {b}" for a, b in zip(words[::4], words[7::4])]
        got = many(alone["texture"], "look_of(t)", texts)
        diff = [t for t, g in zip(texts, got) if any(g[k] != v for k, v in plan(t, output="textures")["look"].items() if k in g)]
        say(not diff, f"texture maker reads {len(texts)} descriptions like the full edition {diff[:3]}")
        jobs = [("old mossy stone wall", "stone"), ("worn wooden planks", "wood"), ("wet cobblestone", "cobble")]

    def tile(a):
        words, where, script = a
        return run(script, words, "--size", "256", "--out", str(work / where), cwd=work)

    with ThreadPoolExecutor(3) as ex:
        a = list(ex.map(tile, [(w, d, alone["texture"]) for w, d in jobs]))
    full = [subprocess.run([sys.executable, str(ROOT / "scripts/texture.py"), w, "--size", "256", "--out", str(work / f"{d}-full")], capture_output=True) for w, d in jobs]
    for (w, d), r, f in zip(jobs, a, full):
        maps = sorted(x.name for x in (work / d).glob("*.png"))
        equal = maps and all((work / d / m).read_bytes() == (work / f"{d}-full" / m).read_bytes() for m in maps)
        say(r.returncode == 0 and f.returncode == 0 and equal, f"texture maker alone: '{w}', {len(maps)} pictures, same as the full edition {r.stderr[-200:]}")
    if jobs:
        say(run(alone["texture"], "--list", cwd=work).stdout.count("\n") == 12, "texture maker alone: 12 materials")

print("Lite is ready" if not bad else f"{len(bad)} checks failed")
sys.exit(bool(bad))
