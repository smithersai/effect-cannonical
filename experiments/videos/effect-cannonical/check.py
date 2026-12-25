"""Checks. `python3 check.py` tests data, captions and layout; add --movies DIR to test rendered files."""
import argparse
import hashlib
import json
import pathlib
import re
import subprocess

from kit import FLOOR, FPS, LEFT, RIGHT, TOP, wrap
from render import HERE, NAMES, film

FAILED = []


def check(ok, label):
    print("ok  " if ok else "FAIL", label)
    if not ok:
        FAILED.append(label)


def data():
    runs = json.loads((HERE / "data/runs.json").read_text())
    registry = json.loads((HERE / "data/registry.json").read_text())
    out = {line[:16].strip(): line[17:] for line in runs["cache_key"]}
    # The tutorial's claim, recomputed without the package or JavaScript.
    document = json.dumps({"task": "resize", "width": 640, "scale": 1}, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(document.encode()).hexdigest()[:12]
    check(out["document"] == document, "tutorial document equals Python's sorted JSON")
    check(out["canonical laptop"] == out["canonical server"] == digest, "tutorial keys equal, and match Python's SHA-256")
    check(out["plain laptop"] != out["plain server"], "plain keys differ")
    check(all(runs["fixtures"].values()) and len(runs["fixtures"]) == 6, "all six public JCS vectors matched")
    trace = runs["trace"]
    check((trace["calls"]["serialize"], trace["calls"]["assertWellFormed"], trace["calls"]["hasToJson"]) == (8, 9, 3),
          "call counts match the drawn tree")
    check(len(trace["output"].encode()) == trace["utf8Bytes"], "byte length recomputed")
    check(list(json.loads(trace["output"])) == sorted(json.loads(trace["output"]), key=lambda k: k.encode("utf-16-be")),
          "trace keys are in UTF-16 order")
    row = next(r for r in runs["bench"]["rows"] if r["keys"] == 1000)
    check(14 <= row["Canonical decode"] / row["JSON.stringify"] <= 16, "caption ratio 'about fifteen times' holds")
    check(len(registry["releases"]) == 19 and len(registry["scope_dependents"]) == 18, "caption counts match registry data")
    check(round(registry["packages"]["canonicalize"]["monthly"] / 1e6) == 32
          and registry["packages"]["canonicalize"]["dependents"] == 745, "caption peer figures match registry data")


def seconds(stamp):
    h, m, s = stamp.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def captions(name, work):
    text = (HERE / "captions" / f"{name}.vtt").read_text()
    check(text == work.vtt(), f"{name}: sidecar matches burned-in captions")
    spans = [(seconds(a), seconds(b)) for a, b in re.findall(r"(\S+) --> (\S+)", text)]
    joined = all(abs(a[1] - b[0]) < 0.002 for a, b in zip(spans, spans[1:]))
    check(spans[0][0] == 0 and abs(spans[-1][1] - work.duration) < 0.002 and joined, f"{name}: captions cover every second")
    rate = max(len(t) / (b - a) for a, b, t in work.cues)
    check(rate <= 17 and all(len(wrap(t)) <= 2 for *_, t in work.cues), f"{name}: peak {rate:.1f} characters a second")
    check(45 <= work.duration <= 90, f"{name}: {work.duration:.2f} s long")


def layout(name, work):
    problems = set()
    for index in range(0, work.frames, 5):
        boxes = work.frame(index).boxes
        for x0, y0, x1, y1, text, limit in boxes:
            if x0 < LEFT - 1 or x1 > min(limit or RIGHT, RIGHT) + 1 or y0 < TOP or y1 > FLOOR:
                problems.add(f"out of bounds: {text!r}")
        for i, a in enumerate(boxes):
            for b in boxes[i + 1:]:
                if min(a[2], b[2]) - max(a[0], b[0]) > 1 and min(a[3], b[3]) - max(a[1], b[1]) > 1:
                    problems.add(f"overlap: {a[4]!r} and {b[4]!r}")
    for problem in sorted(problems):
        print("    ", problem)
    check(not problems, f"{name}: no clipped or overlapping text in every fifth frame")


def movie(name, work, folder):
    path = folder / f"effect-cannonical-{name}.mp4"
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json",
                                      str(path)], capture_output=True, text=True, check=True).stdout)
    kinds = [s["codec_type"] for s in info["streams"]]
    video = info["streams"][kinds.index("video")]
    check(kinds.count("audio") == 0 and kinds.count("subtitle") == 1, f"{name}: no audio stream, one caption track")
    check((video["width"], video["height"], video["avg_frame_rate"]) == (1280, 720, f"{FPS}/1"), f"{name}: 1280x720 at {FPS} fps")
    length = float(video["duration"])
    check(int(video["nb_read_frames"]) == work.frames and abs(length - work.duration) < 0.05,
          f"{name}: {length:.3f} s, {video['nb_read_frames']} frames decoded")
    track = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:s", "-f", "webvtt", "-"], capture_output=True,
                           text=True, check=True).stdout
    check(track.count("-->") == len(work.cues), f"{name}: {len(work.cues)} cues in the embedded track")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--movies", type=pathlib.Path)
    args = parser.parse_args()
    data()
    for each in NAMES:
        captions(each, film(each))
        layout(each, film(each))
        if args.movies:
            movie(each, film(each), args.movies)
    raise SystemExit(f"{len(FAILED)} checks failed" if FAILED else 0)
