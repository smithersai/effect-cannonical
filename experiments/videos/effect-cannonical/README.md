# Videos about `@smthrs/canonical`

Three silent, captioned videos at 1280x720 and 30 fps. They are drawn frame by frame with Pillow and encoded with ffmpeg.

| File             | Story                                                                      |
| ---------------- | -------------------------------------------------------------------------- |
| `state.py`       | Who uses the package, how it is released, and which figures are unavailable |
| `product.py`     | A tutorial: two spellings of one job end up with one cache key             |
| `engineering.py` | One object followed through `Canonical.ts` and `canonicalize.ts`           |

The videos describe commit `e2e968ac14e1ce4bd67e1a6ffb7b221f308c86d7`. Registry figures are from 25 December 2026.
Sources are listed in `CITATIONS.md`.

## Render

You need Python 3.10 or newer, Pillow 13.0.0, ffmpeg with libx264, and the Inter and DejaVu fonts. On Debian or Ubuntu
the font packages are `fonts-inter` and `fonts-dejavu`. Other systems need the two font paths in `kit.py` changed.

```sh
python3 -m pip install -r requirements.txt
python3 render.py state product engineering --out out
python3 check.py --movies out
```

`python3 render.py product --still 20 --out out` saves the frame at 20 seconds as a PNG.

## Captions

Caption text lives next to each scene, and scene length follows from it. After changing a caption, run
`python3 render.py --captions` to rewrite `captions/*.vtt`. Each video has the captions drawn into the picture. It also has
the same text as an embedded track that is off by default, so players do not show it twice.

## Checks

`check.py` recomputes the tutorial result in Python and compares caption claims with the data files. It also tests caption
timing, and looks for clipped or overlapping text in every fifth frame. With `--movies` it also tests the rendered files:
size, frame count, length, no audio, and the embedded captions.

## Refresh the data

Rendering uses the committed snapshots in `data/`. To collect new ones:

```sh
python3 refresh.py registry

git clone https://github.com/smithersai/effect-cannonical checkout
(cd checkout && pnpm install --frozen-lockfile --ignore-scripts)
mkdir vectors
base=https://raw.githubusercontent.com/cyberphone/json-canonicalization/master/testdata
for name in arrays french structures unicode values weird; do
  curl -sSfo "vectors/$name.input.json" "$base/input/$name.json"
  curl -sSfo "vectors/$name.output.json" "$base/output/$name.json"
done
python3 refresh.py runs --checkout checkout --fixtures vectors --work new-folder
```

New figures can make a caption wrong. `check.py` fails when that happens for the figures it knows about, so update the
caption text and run it again.

The recorded run used Node.js 22.24.0, pnpm 12.30.1 and effect 4.2.1. The videos were rendered on Linux
with Python 3.13.18, Pillow 13.0.0 and ffmpeg 6.1.1.
