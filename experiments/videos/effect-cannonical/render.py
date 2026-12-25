"""Render the films. Usage: python3 render.py {state,product,engineering} --out DIR
Add --captions to rewrite captions/*.vtt, or --still SECONDS to save one PNG."""
import argparse
import importlib
import pathlib
import subprocess

from kit import FPS, H, W

HERE = pathlib.Path(__file__).resolve().parent
NAMES = ["state", "product", "engineering"]


def film(name):
    return importlib.import_module(name).FILM


def movie(name, out):
    work = film(name)
    captions = HERE / "captions" / f"{name}.vtt"
    if captions.read_text() != work.vtt():
        raise SystemExit("captions are stale: run render.py --captions")
    target = out / f"effect-cannonical-{name}.mp4"
    command = [
        "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-", "-i", str(captions), "-map", "0:v", "-map", "1:s", "-an", "-c:v", "libx264", "-preset", "medium",
        "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:s", "mov_text", "-metadata:s:s:0", "language=eng",
        "-disposition:s:0", "0", "-threads", "1", "-movflags", "+faststart", "-map_metadata", "-1", str(target),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index in range(work.frames):
            encoder.stdin.write(work.frame(index).image.tobytes())
        encoder.stdin.close()
    if encoder.returncode:
        raise SystemExit(encoder.returncode)
    print(target, f"{work.duration:.2f}s")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="*", metavar="name")
    parser.add_argument("--out", type=pathlib.Path, default=pathlib.Path("out"))
    parser.add_argument("--captions", action="store_true")
    parser.add_argument("--still", type=float)
    args = parser.parse_args()
    if set(args.names) - set(NAMES):
        parser.error(f"names are {NAMES}")
    if args.captions:
        (HERE / "captions").mkdir(exist_ok=True)
        for name in NAMES:
            (HERE / "captions" / f"{name}.vtt").write_text(film(name).vtt())
    elif args.names:
        args.out.mkdir(parents=True, exist_ok=True)
        for name in args.names:
            if args.still is None:
                movie(name, args.out)
            else:
                film(name).frame(round(args.still * FPS)).image.save(args.out / f"{name}-{args.still:g}.png")
    else:
        parser.error("name a film, or pass --captions")
