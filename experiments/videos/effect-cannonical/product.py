"""Video 2: a checked tutorial. Every output line comes from data/runs.json."""
import json
import pathlib

from kit import (CARD, INK, LEFT, MUTED, NIGHT_DIM, NIGHT_GOLD, NIGHT_RUST, NIGHT_TEAL, NIGHT_TEXT, RIGHT, RULE, RUST,
                 TEAL, TINT, Film, code)

HERE = pathlib.Path(__file__).parent
RUNS = json.loads((HERE / "data/runs.json").read_text())
OUTPUT = {line[:16].strip(): line[17:] for line in RUNS["cache_key"]}
SOURCE = (HERE / "example/cache-key.mjs").read_text().splitlines()


def excerpt(first, last):
    """Lines of the real example file, from the one starting `first` to the one starting `last`."""
    start = next(i for i, line in enumerate(SOURCE) if line.startswith(first))
    stop = next(i for i, line in enumerate(SOURCE) if i >= start and line.startswith(last))
    return SOURCE[start:stop + 1]


def opening(f):
    f.text(LEFT, 118, "One job, two machines, one cache key", 46, "bold", limit=RIGHT)
    for i, (name, value) in enumerate((("Laptop", '{ task: "resize", width: 640, scale: 1.0 }'),
                                       ("Server", '{ scale: 1, width: 6.4e2, task: "resize" }'))):
        y = 170 + i * 118
        f.box(LEFT, y, 860, y + 98, CARD, RULE)
        f.text(92, y + 36, name, 20, "semi", MUTED, CARD)
        f.text(92, y + 74, value, 24, "mono", ground=CARD, limit=844)
        a = f.on(1, i * 0.5)
        f.arrow(876, y + 50, 944, y + 50, RUST, a)
        f.text(962, y + 59, OUTPUT[f"plain {name.lower()}"], 26, "monobold", RUST, a=a, limit=RIGHT)
    a = f.on(1, 1.0)
    f.text(LEFT, 470, "Hashing plain JSON.stringify output gives two keys.", 30, "semi", RUST, a=a)
    f.text(LEFT, 514, "The cache misses, and the same work runs twice.", 26, a=a)
    f.source("Hashes are the first 12 hex digits of SHA-256, from our run.")


def setup(f):
    f.title("1. Get a checkout that runs")
    lines = [
        [("$ ", NIGHT_DIM), ("git clone https://github.com/smithersai/effect-cannonical", NIGHT_TEXT)],
        [("$ ", NIGHT_DIM), ("cd effect-cannonical", NIGHT_TEXT)],
        [("$ ", NIGHT_DIM), ("git checkout e2e968ac14e1", NIGHT_TEXT)],
        [("$ ", NIGHT_DIM), ("pnpm install --frozen-lockfile --ignore-scripts", NIGHT_TEXT)],
    ]
    bottom = code(f, LEFT, 134, RIGHT, lines, 24, step=44)
    a = f.on(0, 0.9)
    f.text(LEFT, bottom + 58, "You need", 24, "semi", a=a)
    f.text(210, bottom + 58, "Node.js 22.19 or newer, and pnpm", 24, a=a)
    f.text(LEFT, bottom + 100, "We ran", 24, "semi", a=a)
    f.text(210, bottom + 100, f"Node.js {RUNS['trace']['node'][1:]}, pnpm 12.30.1, effect {RUNS['effect']}", 24, a=a)
    f.text(LEFT, bottom + 142, "No build", 24, "semi", a=a)
    f.text(210, bottom + 142, "Node runs the TypeScript source directly inside the checkout", 24, a=a)
    f.source("Versions from package.json and our run, 25 Dec 2026.")


def script(f):
    f.title("2. Hash the canonical document instead")
    lines = excerpt("import { Canonical }", "const server")
    code(f, LEFT, 126, RIGHT, lines, 20, step=33, label="cache-key.mjs, saved in the checkout", lit=(4,),
         glow=f.on(1))
    a = f.on(1, 0.3)
    f.text(LEFT, 542, "Schema.decodeUnknownSync(Canonical)", 24, "monobold", TEAL, a=a)
    f.text(600, 542, "is the whole API used here.", 24, a=a, limit=RIGHT)
    f.source("Excerpt: the console.log lines are left out here. The full file is in the source bundle.")


def result(f):
    f.title("3. Run it and compare the keys")
    t = lambda i: f.on(0, 0.6 + i * 0.35, 0.2)
    code(f, LEFT, 126, RIGHT, [[("$ ", NIGHT_DIM), ("node cache-key.mjs", NIGHT_TEXT)]] + [""] * 5, 24, step=46)
    names = ["plain laptop", "plain server", "canonical laptop", "canonical server", "document"]
    for i, name in enumerate(names):
        color = NIGHT_RUST if i < 2 else NIGHT_TEAL if i < 4 else NIGHT_GOLD
        y = 144 + 46 * (i + 1) + 31
        f.text(86, y, name, 24, "mono", NIGHT_DIM, "#182029", t(i))
        f.text(370, y, OUTPUT[name], 24, "monobold", color, "#182029", t(i), limit=RIGHT - 16)
    a = f.on(1)
    f.text(LEFT, 482, "Success looks like this:", 26, "semi", TEAL, a=a)
    f.text(390, 482, "the two canonical keys are equal.", 26, a=a)
    f.text(LEFT, 528, "Keys come out sorted. 6.4e2 and 640 were already the same number in JavaScript.", 23, color=MUTED,
           a=f.on(1, 0.5), limit=RIGHT)
    f.source("Output copied from data/runs.json, recorded 25 Dec 2026.")


def refusal(f):
    f.title("4. Check that bad data is refused")
    f.text(LEFT, 146, "width: 0 / 0 is NaN, which JSON cannot represent", 26, "medium")
    f.box(LEFT, 180, RIGHT, 306, CARD, RUST)
    f.text(92, 222, "JSON.stringify", 22, "semi", RUST, CARD)
    f.text(92, 272, OUTPUT["plain broken"], 28, "mono", ground=CARD)
    f.text(700, 272, "NaN silently became null", 26, "medium", RUST, CARD, f.on(0, 0.8), limit=RIGHT - 16)
    a = f.on(1)
    f.box(LEFT, 330, RIGHT, 456, TINT, TEAL, a)
    f.text(92, 372, "Canonical", 22, "semi", TEAL, TINT, a)
    f.text(92, 422, "SchemaError: " + OUTPUT["canonical broken"], 28, "mono", ground=TINT, a=a)
    f.text(700, 422, "no document, so no key", 26, "medium", TEAL, TINT, f.on(1, 0.6), limit=RIGHT - 16)
    f.text(LEFT, 522, "A wrong key would be worse than an error: it could match other work.", 26, a=f.on(1, 0.9), limit=RIGHT)
    f.source("Both lines are from our run.")


def install(f):
    f.title("5. Use it in another project")
    ok, bad = RUNS["install_probes"]["built_and_packed"], RUNS["install_probes"]["source_archive"]
    assert ok["exit"] == 0 and bad["exit"] != 0
    lines = [[("$ ", NIGHT_DIM), (text, NIGHT_TEXT)] for text in ("pnpm run build", "pnpm pack --out canonical.tgz")]
    code(f, LEFT, 126, RIGHT, lines, 24, step=42)
    f.text(LEFT, 288, "✓", 28, "symbol", TEAL)
    f.text(104, 288, "Built, packed, then installed with npm: the example ran.", 26, "medium", limit=RIGHT)
    a = f.on(1)
    f.box(LEFT, 330, RIGHT, 542, CARD, RUST, a)
    f.text(92, 376, "Do not install the raw source archive on plain Node", 26, "semi", RUST, CARD, a)
    f.text(92, 424, bad["error"], 22, "mono", ground=CARD, a=a, limit=RIGHT - 16)
    f.text(92, 470, "The README says it works, but at this commit the dist folder is not committed,", 23, ground=CARD, a=a,
           limit=RIGHT - 16)
    f.text(92, 504, "and Node does not strip types from files under node_modules.", 23, ground=CARD, a=a, limit=RIGHT - 16)
    f.source("Tested with a git archive of e2e968a on Node.js 22.24.0, 25 Dec 2026.")


def proof(f):
    f.title("How to tell it worked")
    vectors = RUNS["fixtures"]
    rows = [
        ("1 key", "Laptop and server canonical documents hash the same"),
        (f"{sum(vectors.values())} of {len(vectors)}", "Public JCS test vectors matched byte for byte"),
        (f"{RUNS['tests']['passed']}", "Tests in the project's own suite passed"),
    ]
    for i, (number, text) in enumerate(rows):
        a, y = f.on(0, 0.2 + i * 0.6), 134 + i * 122
        f.box(LEFT, y, RIGHT, y + 104, CARD, RULE, a)
        f.text(96, y + 68, number, 44, "bold", TEAL, CARD, a)
        f.text(330, y + 64, text, 28, "medium", INK, CARD, a, limit=RIGHT - 16)
    f.text(LEFT, 548, "Not run: the formatter check, whose plugins could not be downloaded here.", 22, color=MUTED,
           a=f.on(0, 2.0), limit=RIGHT)
    f.source("Vectors: github.com/cyberphone/json-canonicalization. Results: data/runs.json.")


FILM = Film("product", [
    (opening, [
        "Two machines describe the same job, but write its fields in a different order.",
        "Hash the plain JSON and you get two cache keys for one job.",
    ]),
    (setup, [
        "Start with a checkout at a fixed commit and install its locked dependencies.",
    ]),
    (script, [
        "The example is a small script that imports Canonical and defines the same job twice.",
        "Decoding through Canonical returns one standard document, and we hash that.",
    ]),
    (result, [
        "Run it. The plain keys differ, and the canonical keys are the same.",
        "Equal canonical keys are the result to look for.",
    ]),
    (refusal, [
        "Now break the input. Plain JSON turns a failed calculation into null.",
        "Canonical refuses it, so a bad value never becomes a valid-looking key.",
    ]),
    (install, [
        "To use it elsewhere, build and pack it first. That route worked in our test.",
        "Installing the raw source archive failed on Node, despite what the README says.",
    ]),
    (proof, [
        "Three checks back this up: equal keys, matching public vectors, and a passing test suite.",
    ]),
])
