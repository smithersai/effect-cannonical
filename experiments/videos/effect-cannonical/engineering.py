"""Video 3: one object traced through the source. Counts and timings come from data/runs.json."""
import json
import math
import pathlib

from kit import (CARD, GOLD, INK, LEFT, MUTED, PAPER, RIGHT, RULE, RUST, TEAL, TINT, Film, code)

RUNS = json.loads((pathlib.Path(__file__).parent / "data/runs.json").read_text())
TRACE, BENCH = RUNS["trace"], RUNS["bench"]["rows"]
CALLS = TRACE["calls"]
SMILEY, DALET = "\U0001f602", "\ufb33"


def opening(f):
    f.text(LEFT, 116, "From one object to one exact string", 46, "bold", limit=RIGHT)
    lines = [
        "{",
        f'  "{DALET}": "dalet",',
        f'  "{SMILEY}": "smiley",',
        '  at: new Date("2026-12-18T20:33:15Z"),',
        '  tags: ["b", "a"],',
        "  skip: undefined",
        "}",
    ]
    code(f, LEFT, 152, 760, lines, 22, step=36, label="the request")
    for i, (head, body) in enumerate((("Two unusual keys", "test the sort order"), ("A Date", "has its own toJSON"),
                                      ("An undefined field", "must disappear"))):
        a = f.on(0, 0.6 + i * 0.6)
        f.text(800, 220 + i * 82, head, 26, "semi", TEAL, a=a)
        f.text(800, 252 + i * 82, body, 23, a=a, limit=RIGHT)
    a = f.on(1)
    f.box(LEFT, 490, RIGHT, 562, TINT, TEAL, a)
    f.text(640, 535, TRACE["output"], 22, "mono", TEAL, TINT, a, align="center", limit=RIGHT - 10)
    f.source("Real output, recorded with Node.js 22.24.0 at commit e2e968a.")


def path(f):
    f.title("The path crosses three layers")
    lanes = (("effect", "library", 134), ("Canonical.ts", "the schema", 284), ("canonicalize.ts", "the serializer", 434))
    for name, role, y in lanes:
        f.box(LEFT, y, RIGHT, y + 126, "#EFECE2", None, radius=6)
        f.text(80, y + 58, name, 20, "semi", ground="#EFECE2")
        f.text(80, y + 86, role, 18, color=MUTED, ground="#EFECE2")
    steps = [
        (260, 164, 250, "1", "decodeUnknownSync", 0, 0.2),
        (260, 314, 250, "2", "Effect.try", 0, 1.0),
        (260, 464, 250, "3", "canonicalize", 0, 1.8),
        (590, 464, 250, "4", "serialize", 1, 0.0),
        (590, 314, 250, "5", "JSON.parse(result)", 1, 1.2),
        (930, 314, 262, "6", "brand the string", 1, 2.0),
        (930, 164, 262, "7", "return to caller", 1, 2.7),
    ]
    for x, y, w, number, label, cue, delay in steps:
        a = f.on(cue, delay)
        f.box(x, y, x + w, y + 66, CARD, TEAL, a, 8, ground="#EFECE2")
        f.text(x + 14, y + 41, number, 20, "bold", TEAL, CARD, a)
        f.text(x + 38, y + 40, label, 18, "mono", ground=CARD, a=a, limit=x + w - 6)
    arrows = [((385, 230), (385, 312), 0, 0.7), ((385, 380), (385, 462), 0, 1.5), ((510, 497), (588, 497), 0, 2.4),
              ((715, 464), (715, 382), 1, 0.9), ((840, 347), (928, 347), 1, 1.7), ((1061, 314), (1061, 232), 1, 2.4)]
    for tail, head, cue, delay in arrows:
        f.arrow(*tail, *head, INK, f.on(cue, delay))
    a = f.on(1, 0.3)
    f.line([(840, 485), (880, 485), (880, 512)], RUST, a, 3, "#EFECE2")
    f.arrow(880, 512, 842, 512, RUST, a)
    f.text(896, 514, "calls itself for each value", 20, "medium", RUST, "#EFECE2", a, limit=RIGHT - 6)
    f.source("Files: src/Canonical.ts and src/internal/canonicalize.ts at e2e968a.")


def source(f):
    f.title("The core is one recursive function")
    lines = [
        "if (hasToJson(value)) {",
        "  return serialize(value.toJSON(), ancestors)",
        "}",
        "// ... arrays are handled here ...",
        "const members = Object.keys(record).sort().flatMap((key) => {",
        "  const member = record[key]",
        '  if (member === undefined || typeof member === "symbol") {',
        "    return []",
        "  }",
        "  return [`${JSON.stringify(assertWellFormed(key))}:${serialize(member, ancestors)}`]",
        "})",
    ]
    first, second = f.on(0, 0.8), f.on(1)
    glow = {0: first * (1 - second), 1: first * (1 - second), 4: second, 6: second, 7: second}
    code(f, LEFT, 122, RIGHT, lines, 20, step=32, label="src/internal/canonicalize.ts, excerpt from serialize()")
    # The two highlights fade at different times, so mark rows with side bars instead of one shared band.
    for row, amount in glow.items():
        if amount > 0.02:
            y = 166 + 32 * row
            f.draw.rectangle((LEFT + 8, y + 3, LEFT + 13, y + 3 + round(27 * amount)), "#EBCB7A")
    f.text(LEFT, 568, "The Date is replaced by its own text.", 24, "medium", TEAL,
           a=first if f.t < f.cues[1] else 0)
    f.text(LEFT, 568, "Keys are sorted, and the undefined field is dropped.", 24, "medium", TEAL,
           a=second)
    f.source("Project code, MIT licence. The comment line marks omitted code.")


def tree(f):
    f.title("Our object needs eight calls to serialize()")
    nodes = [
        (1, 370, 160, "object", None), (2, 120, 290, "at: Date", 1), (3, 120, 420, "ISO string", 2),
        (4, 330, 290, "tags: array", 1), (5, 270, 420, '"b"', 4), (6, 390, 420, '"a"', 4),
        (7, 530, 290, f"{SMILEY}: text", 1), (8, 720, 290, f"{DALET}: text", 1),
    ]
    place = {n: (x, y) for n, x, y, *_ in nodes}
    for n, x, y, label, parent in nodes:
        if parent:
            px, py = place[parent]
            f.line([(px + 64, py + 62), (x + 64, y)], MUTED, f.on(0, 0.3 + n * 0.4), 2)
    for n, x, y, label, parent in nodes:
        a = f.on(0, 0.3 + n * 0.4)
        half = 50 if n in (5, 6) else 78
        f.box(x + 64 - half, y, x + 64 + half, y + 62, CARD, TEAL, a, 8)
        f.text(x + 64, y + 26, str(n), 18, "bold", TEAL, CARD, a, align="center")
        f.text(x + 64, y + 50, label, 18, "medium", ground=CARD, a=a, align="center", limit=x + 62 + half)
    f.text(LEFT, 540, "Numbers show call order. Siblings run in sorted key order.", 22, color=MUTED)
    tallies = (("serialize", "8 values visited"), ("assertWellFormed", "4 keys and 5 strings"),
               ("hasToJson", "3 objects"))
    for i, (name, note) in enumerate(tallies):
        a, y = f.on(1, i * 0.35), 150 + i * 118
        f.box(910, y, RIGHT, y + 102, CARD, RULE, a)
        f.text(930, y + 66, str(CALLS[name]), 46, "bold", TEAL, CARD, a)
        f.text(986, y + 44, name, 20, "mono", ground=CARD, a=a, limit=RIGHT - 8)
        f.text(986, y + 76, note, 20, color=MUTED, ground=CARD, a=a, limit=RIGHT - 8)
    f.source("Counted by V8 precise coverage on unmodified source (example/trace.mjs).")


def order(f):
    f.title("Sorting compares 16-bit units, not characters")
    f.text(520, 156, "character number", 21, "medium", MUTED, align="center")
    f.text(850, 156, "first 16-bit unit", 21, "medium", MUTED, align="center")
    for i, (glyph, name, point, unit) in enumerate(((SMILEY, "smiley", "1F602", "D83D"), (DALET, "dalet", "FB33", "FB33"))):
        y = 180 + i * 126
        f.box(LEFT, y, RIGHT, y + 106, CARD, RULE)
        f.text(110, y + 70, glyph, 48, ground=CARD)
        f.text(200, y + 66, name, 28, "medium", ground=CARD)
        f.text(520, y + 68, point, 36, "mono", MUTED, CARD, align="center")
        f.text(850, y + 68, unit, 36, "monobold", TEAL, CARD, f.on(0, 0.8), align="center")
        f.text(1080, y + 66, ("sorts first", "sorts second")[i], 25, "semi", TEAL, CARD, f.on(1), align="center",
               limit=RIGHT - 8)
    a = f.on(1, 0.4)
    f.text(LEFT, 482, "D83D is less than FB33, so the smiley comes first.", 28, "semi", a=a)
    f.text(LEFT, 526, "RFC 8785 requires this order, and JavaScript's default sort already does it.", 24, a=a, limit=RIGHT)
    f.source("Hexadecimal values. The order matches the public JCS vector named weird.json.")


def refuse(f):
    f.title("Values with no exact form stop the trace")
    lines = [
        "if (code >= 0xd800 && code <= 0xdbff) {",
        "  const next = value.charCodeAt(index + 1)",
        "  if (index + 1 >= value.length || next < 0xdc00 || next > 0xdfff) {",
        '    throw new TypeError("Lone surrogate is not allowed")',
    ]
    code(f, LEFT, 116, RIGHT, lines, 19, step=29, label="src/internal/canonicalize.ts, excerpt from assertWellFormed()")
    names = (("NaN", "NaN"), ("cycle", "object containing itself"), ("bigint", "BigInt"),
             ("lone surrogate", "half of a character pair"))
    f.text(LEFT, 336, "Input", 19, "semi", MUTED)
    f.text(430, 336, "Message we recorded", 19, "semi", MUTED)
    for i, (key, label) in enumerate(names):
        a, y = f.on(0, 0.4 + i * 0.35), 374 + i * 41
        f.line([(LEFT, y - 28), (RIGHT, y - 28)], RULE, a, 1)
        f.text(LEFT, y, label, 22, "medium", a=a, limit=420)
        f.text(430, y, TRACE["refusals"][key].split(": ", 1)[1], 20, "mono", RUST, a=a, limit=930)
    a = f.on(1)
    f.box(950, 352, RIGHT, 512, TINT, TEAL, a)
    f.text(970, 392, "Effect.try", 21, "monobold", TEAL, TINT, a)
    f.text(970, 426, "catches each one and", 20, ground=TINT, a=a, limit=RIGHT - 8)
    f.text(970, 454, "reports it as a schema", 20, ground=TINT, a=a, limit=RIGHT - 8)
    f.text(970, 482, "issue: InvalidValue", 20, ground=TINT, a=a, limit=RIGHT - 8)
    f.text(LEFT, 560, "The caller gets an error, never a best guess.", 25, "semi", TEAL, a=a)
    f.source("Messages from example/trace.mjs, run at e2e968a.")


def cost(f):
    f.title("Exactness costs more than JSON.stringify")
    f.text(LEFT, 132, "Median time per object, microseconds, both axes logarithmic", 21, color=MUTED)
    x = lambda keys: 150 + (math.log10(keys) - 1) / 3 * 600
    y = lambda us: 520 - (math.log10(us) + 1) / 6 * 350
    for power in range(-1, 6, 2):
        f.line([(150, y(10 ** power)), (750, y(10 ** power))], RULE, thick=1)
        f.text(138, y(10 ** power) + 6, f"{10 ** power:,}" if power > 0 else "0.1", 18, color=MUTED, align="right")
    for row in BENCH:
        f.text(x(row["keys"]), 548, f"{row['keys']:,}", 18, color=MUTED, align="center")
    f.text(820, 548, "keys", 18, color=MUTED)
    series = (("JSON.stringify", INK, 0.2, 14), ("canonicalize()", GOLD, 0.9, 22), ("Canonical decode", TEAL, 1.6, -8))
    for name, color, delay, shift in series:
        a = f.on(0, delay, 0.9)
        points = [(x(row["keys"]), y(row[name])) for row in BENCH]
        reach = a * (len(points) - 1)
        shown = points[:int(reach) + 1]
        if int(reach) < len(points) - 1:
            (x0, y0), (x1, y1), part = points[int(reach)], points[int(reach) + 1], reach - int(reach)
            shown = shown + [(x0 + (x1 - x0) * part, y0 + (y1 - y0) * part)]
        if a > 0.02:
            f.line(shown, color, 1, 4)
            for px, py in points[:int(reach + 0.01) + 1]:
                f.draw.ellipse((px - 6, py - 6, px + 6, py + 6), color)
        f.text(768, points[-1][1] + shift, name, 20, "semi", color, a=f.on(0, delay + 0.7))
    big = next(row for row in BENCH if row["keys"] == 1000)
    f.text(980, 330, "At 1,000 keys", 24, "semi")
    for i, (name, color, *_) in enumerate(series):
        f.text(980, 372 + i * 38, f"{big[name]:,.0f} µs", 26, "bold", color, a=f.on(0, 1.0 + i * 0.7))
        f.text(1100, 372 + i * 38, ("stringify", "serialize", "full decode")[i], 20, a=f.on(0, 1.0 + i * 0.7), limit=RIGHT)
    f.source("Our run on a shared sandbox, Node.js 22.24.0, 31 samples each. Treat as rough.")


def recheck(f):
    f.title("One step here is gone from the npm line")
    lines = [
        "const result = canonicalize(value)",
        "if (result === undefined) {",
        '  throw new TypeError("The value is not valid JSON")',
        "}",
        "JSON.parse(result)",
        "return result",
    ]
    code(f, LEFT, 126, RIGHT, lines, 23, step=38, label="src/Canonical.ts, inside Effect.try", lit=(4,), glow=f.on(0, 0.8))
    f.text(LEFT, 454, "Here", 25, "semi", TEAL)
    f.text(220, 454, "the result is parsed again, as a check that it is valid JSON", 25, limit=RIGHT)
    a = f.on(1)
    f.text(LEFT, 502, "npm rc.29", 25, "semi", TEAL, a=a)
    f.text(220, 502, "drops the check, so the serializer must refuse everything itself", 25, a=a, limit=RIGHT)
    f.source("Compared with src/Canonical.ts inside @smthrs/canonical 1.0.0-rc.29 from npm.")


def closing(f):
    f.text(LEFT, 150, "The whole trip", 52, "bold")
    steps = (("check", "each value"), ("sort", "each key"), ("join", "one string"), ("parse", "once more"), ("brand", "the type"))
    for i, (verb, what) in enumerate(steps):
        a, x = f.on(0, 0.2 + i * 0.4), LEFT + i * 236
        f.box(x, 200, x + 208, 320, CARD, TEAL, a)
        f.text(x + 104, 254, verb, 32, "bold", TEAL, CARD, a, align="center")
        f.text(x + 104, 292, what, 22, ground=CARD, a=a, align="center")
        if i:
            f.arrow(x - 26, 260, x - 3, 260, INK, a)
    a = f.on(0, 2.2)
    f.box(LEFT, 372, RIGHT, 444, TINT, TEAL, a)
    f.text(640, 417, TRACE["output"], 22, "mono", TEAL, TINT, a, align="center", limit=RIGHT - 10)
    f.text(LEFT, 506, f"{TRACE['utf8Bytes']} bytes in UTF-8, ready to hash.", 30, "semi", ground=PAPER, a=f.on(0, 2.6))


FILM = Film("engineering", [
    (opening, [
        "This object has awkward keys, a date and an undefined field.",
        "Let's follow it until it becomes one exact string.",
    ]),
    (path, [
        "The call enters through Effect, passes the schema, and reaches the serializer.",
        "serialize calls itself, then the result is parsed, branded and returned.",
    ]),
    (source, [
        "First, anything with a toJSON method, such as our Date, is replaced by its result.",
        "Then keys are sorted, and undefined fields are left out.",
    ]),
    (tree, [
        "Our object takes eight calls, one for each value and one more for the date's text.",
        "Nine strings are checked along the way: four keys and five values.",
    ]),
    (order, [
        "The two unusual keys show a subtle rule: order depends on 16-bit units.",
        "By that rule the smiley sorts before the Hebrew letter.",
    ]),
    (refuse, [
        "Some values have no exact JSON form, so the serializer throws.",
        "The schema layer turns that into a typed error.",
    ]),
    (cost, [
        "At 1,000 keys a full decode took about fifteen times as long as JSON.stringify.",
    ]),
    (recheck, [
        "Part of that cost is parsing the finished string again as a check.",
        "The newer npm release removes this step and relies on the serializer.",
    ]),
    (closing, [
        "Check, sort, join, parse and brand: equal data comes out as equal bytes.",
    ]),
])
