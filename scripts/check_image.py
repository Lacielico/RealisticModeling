#!/usr/bin/env python3
"""Measure what the eye can miss. Always look at the full-size picture as well.

  python check_image.py look picture.png              too dark, blown out, colour cast, blurry, empty, colour steps
  python check_image.py compare scene.png film.mp4    does the film still have the colours of the scene?
  python check_image.py loop film.mp4                 does the end run into the start without a jump?
  python check_image.py motion film.mp4               does it move, and are there frozen or jumping frames?

Needs: pip install pillow numpy. Films also need ffmpeg. The exit code is 1 when something needs attention.
"""

import argparse, io, json, subprocess, sys
import numpy as np
from PIL import Image

VIDEO = (".mp4", ".webm", ".mkv", ".mov", ".gif")


def run(*cmd):
    done = subprocess.run(cmd, capture_output=True)
    if done.returncode:
        sys.exit(f"{cmd[0]} failed: {done.stderr.decode(errors='replace')[-400:]}")
    return done.stdout


def frame(path, at=0.0):
    """One picture as numbers 0-1. `at` is the second to take from a film."""
    if not str(path).lower().endswith(VIDEO):
        return np.asarray(Image.open(path).convert("RGB"), np.float32) / 255
    png = run("ffmpeg", "-v", "error", "-ss", str(at), "-i", path, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-")
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB"), np.float32) / 255


def film(path, width=320):
    """All frames, small and grey, as numbers 0-255."""
    info = json.loads(
        run("ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", path)
    )["streams"][0]
    height = max(2, round(width * info["height"] / info["width"] / 2) * 2)
    raw = run(
        "ffmpeg",
        "-v",
        "error",
        "-i",
        path,
        "-vf",
        f"scale={width}:{height}:flags=area",
        "-pix_fmt",
        "gray",
        "-f",
        "rawvideo",
        "-",
    )
    return np.frombuffer(raw, np.uint8).reshape(-1, height, width).astype(np.float32)


def light(a):
    return a @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def look(path):
    a = frame(path)
    y = light(a)
    notes = []
    low, mid, high = np.percentile(y, [2, 50, 98])
    print(f"size {a.shape[1]}x{a.shape[0]}  dark {low:.2f}  middle {mid:.2f}  bright {high:.2f}")
    blown = float((a.min(2) > 0.985).mean())
    black = float((a.max(2) < 0.012).mean())
    if blown > 0.04:
        notes.append(f"{blown:.0%} is pure white: lower the light or the exposure (fine for a white studio)")
    if black > 0.10:
        notes.append(f"{black:.0%} is pure black: add sky or bounce light (fine for night)")
    if high - low < 0.30:
        notes.append("flat: little difference between dark and bright. Lower the fill light or add a stronger key light")
    if mid < 0.10:
        notes.append("very dark overall")
    cast = a.reshape(-1, 3).mean(0)
    cast = cast / max(cast.mean(), 1e-4)
    if cast.max() - cast.min() > 0.9:
        notes.append("strong colour cast: check that it is meant (lantern light, sunset)")
    # sharpness is judged where there is detail, so a soft sky does not count against it
    gy, gx = np.gradient(y)
    g = np.hypot(gx, gy)
    edge = float(np.percentile(g, 99))
    print(f"sharpness {edge:.3f}")
    if edge < 0.035:
        notes.append("soft: render larger and shrink, or reduce blur")
    # colour steps: wide, smooth areas that use only a few levels
    h, w = y.shape
    tiles = y[: h // 32 * 32, : w // 32 * 32].reshape(h // 32, 32, w // 32, 32).swapaxes(1, 2).reshape(-1, 1024)
    smooth = tiles[(np.ptp(tiles, 1) > 0.012) & (np.ptp(tiles, 1) < 0.05)]
    if len(smooth) > 8:
        levels = np.median([len(np.unique(np.round(t * 255 * 4))) / (np.ptp(t) * 255 + 1) for t in smooth[:400]])
        if levels < 1.05:
            notes.append("possible colour steps in smooth areas: add fine noise before saving")
    return notes


def compare(one, two, at):
    a, b = frame(one, at), frame(two, at)
    if a.shape != b.shape:
        size = (min(a.shape[1], b.shape[1]), min(a.shape[0], b.shape[0]))
        a, b = (
            np.asarray(Image.fromarray((x * 255).astype(np.uint8)).resize(size, Image.LANCZOS), np.float32) / 255 for x in (a, b)
        )
    shift = (b - a).reshape(-1, 3).mean(0) * 255
    contrast = float(light(b).std() / max(light(a).std(), 1e-4))
    worst = float(np.abs(b - a).mean() * 255)
    print(
        f"average shift red {shift[0]:+.1f}  green {shift[1]:+.1f}  blue {shift[2]:+.1f} (of 255)  contrast x{contrast:.2f}  mean difference {worst:.1f}"
    )
    notes = []
    if np.abs(shift).max() > 3:
        notes.append("colours moved: convert with bt709 and label the film bt709, limited range")
    if not 0.95 < contrast < 1.05:
        notes.append("contrast changed: the full/limited range setting is probably wrong")
    if worst > 8:
        notes.append("the pictures differ a lot: is it the same moment and the same size?")
    return notes


def loop(path):
    f = film(path)
    step = np.abs(np.diff(f, axis=0)).mean((1, 2))
    seam = float(np.abs(f[0] - f[-1]).mean())
    usual = float(np.median(step))
    top = float(np.percentile(step, 95))
    print(f"{len(f)} frames  usual change per frame {usual:.2f}  change at the seam {seam:.2f}")
    return ["the seam jumps: make the film with --loop"] if seam > max(top * 1.6, usual * 2.5, 0.6) else []


def motion(path):
    f = film(path)
    step = np.abs(np.diff(f, axis=0)).mean((1, 2))
    usual = float(np.median(step))
    notes = []
    moving = float((np.ptp(f[:: max(1, len(f) // 40)], axis=0) > 6).mean())
    print(f"{len(f)} frames  usual change per frame {usual:.2f}  part of the picture that moves {moving:.0%}")
    if moving < 0.02:
        notes.append("almost nothing moves: raise wind, water or camera movement")
    if usual > 0.05 and (frozen := int((step < usual * 0.05).sum())):
        notes.append(f"{frozen} frozen frames")
    if jumps := int((step > max(usual * 4, 2)).sum()):
        notes.append(f"{jumps} sudden jumps")
    return notes


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("job", choices=["look", "compare", "loop", "motion"])
    p.add_argument("files", nargs="+")
    p.add_argument("--at", type=float, default=0.0, help="second to compare")
    o = p.parse_args()
    if o.job == "compare" and len(o.files) != 2:
        p.error("compare needs two files")
    bad = 0
    for item in [o.files] if o.job == "compare" else [[f] for f in o.files]:
        print(*item)
        notes = compare(*item, o.at) if o.job == "compare" else {"look": look, "loop": loop, "motion": motion}[o.job](*item)
        for n in notes:
            print("  LOOK AT THIS:", n)
        if not notes:
            print("  ok")
        bad |= bool(notes)
    sys.exit(bad)
