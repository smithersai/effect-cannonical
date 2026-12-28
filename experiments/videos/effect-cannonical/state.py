"""Video 1: who uses @smthrs/canonical, from dated registry and git records."""
import datetime
import json
import math
import pathlib

from kit import CARD, GOLD, INK, LEFT, MUTED, PAPER, RIGHT, RULE, RUST, TEAL, TINT, Film, ease, width

DATA = json.loads((pathlib.Path(__file__).parent / "data/registry.json").read_text())
OURS = DATA["packages"]["@smthrs/canonical"]
RELEASES = [datetime.date.fromisoformat(day) for _, day in DATA["releases"]]


def opening(f):
    f.text(LEFT, 196, "One package name,", 64, "bold", limit=RIGHT)
    f.text(LEFT, 272, "two separate lines", 64, "bold", limit=RIGHT)
    f.text(LEFT, 346, "Who uses @smthrs/canonical?", 30, color=TEAL, limit=RIGHT)
    a = f.on(1)
    f.box(LEFT, 404, RIGHT, 548, CARD, RULE, a)
    f.text(96, 460, "{ b: 2, a: 1 }", 28, "mono", ground=CARD, a=a)
    f.text(96, 512, "{ a: 1, b: 2 }", 28, "mono", ground=CARD, a=a)
    b = f.on(1, 0.7)
    f.arrow(372, 476, 500, 476, TEAL, b)
    f.text(528, 486, '{"a":1,"b":2}', 30, "monobold", TEAL, CARD, b)
    c = f.on(1, 1.4)
    f.arrow(796, 476, 890, 476, TEAL, c)
    f.text(916, 486, "one digest", 30, "semi", ground=CARD, a=c, limit=RIGHT - 16)


def lines(f):
    f.title("The repository and the npm package have split")
    start, end = datetime.date(2026, 8, 1), datetime.date(2026, 12, 31)
    x = lambda day: 330 + (day - start).days / (end - start).days * 850
    for month in range(8, 13):
        day = datetime.date(2026, month, 1)
        f.line([(x(day), 150), (x(day), 556)], RULE, thick=1)
        f.text(x(day) + 8, 166, day.strftime("%b"), 18, color=MUTED)
    f.text(LEFT, 236, "This repository", 24, "semi")
    f.text(LEFT, 266, "effect-cannonical", 18, color=MUTED)
    f.line([(x(datetime.date(2026, 8, 25)), 240), (x(datetime.date(2026, 12, 18)), 240)], INK)
    for day, label in ((datetime.date(2026, 8, 25), "extracted 25 Aug"), (datetime.date(2026, 12, 18), "last commit 18 Dec")):
        f.draw.ellipse((x(day) - 9, 231, x(day) + 9, 249), INK)
        right = day.month == 12
        f.text(x(day) + (24 if right else -9), 280, label, 18, align="right" if right else "left", limit=RIGHT)
    f.text((x(datetime.date(2026, 8, 25)) + x(datetime.date(2026, 12, 18))) / 2, 226, "version stays 0.1.0", 20,
           "medium", align="center")
    a = f.on(1)
    f.text(LEFT, 376, "npm package", 24, "semi", TEAL, a=a)
    f.text(LEFT, 406, "smithers monorepo", 18, color=MUTED, a=a)
    # Cumulative release count, revealed in date order.
    shown = f.on(1, 0.3, 2.2) * len(RELEASES)
    y = lambda count: 540 - count * 10
    points = [(x(RELEASES[0]), y(0))]
    for count, day in enumerate(RELEASES, 1):
        if count <= shown + 1e-6:
            points += [(x(day), points[-1][1]), (x(day), y(count))]
    if len(points) > 1:
        f.line(points, TEAL, thick=4)
    b = f.on(1, 0.4)
    f.text(x(RELEASES[0]) + 24, 542, "first: 1.0.0-rc.2, 9 Oct", 18, color=TEAL, a=b)
    c = f.on(1, 2.3)
    f.text(x(RELEASES[-1]) - 4, 334, f"{len(RELEASES)} release candidates", 20, "semi", TEAL, a=c, align="right")
    f.source("Sources: git history at e2e968a; registry.npmjs.org, 25 Dec 2026. Steps show cumulative npm releases.")


def downloads(f):
    f.title("npm downloads belong to the monorepo line")
    grow = f.on(0, 0.1, 1.2)
    f.box(LEFT, 140, 624, 400, CARD, RULE)
    f.text(96, 270, f"{round(OURS['monthly'] * grow):,}", 92, "bold", TEAL, CARD, limit=608)
    f.text(96, 330, "downloads, last month", 26, ground=CARD, limit=608)
    a = f.on(0, 0.8)
    f.box(656, 140, RIGHT, 400, CARD, RULE, a)
    f.text(688, 270, f"{OURS['weekly']:,}", 92, "bold", TEAL, CARD, a, limit=RIGHT - 16)
    f.text(688, 330, "downloads, last week", 26, ground=CARD, a=a, limit=RIGHT - 16)
    b = f.on(1)
    f.text(LEFT, 462, "A download is not a user.", 28, "semi", RUST, a=b)
    f.text(LEFT, 504, "CI runs, mirrors and repeat installs all count. Installs from this repository do not.", 24, a=b,
           limit=RIGHT)
    f.source("Source: registry.npmjs.org search record, retrieved 25 Dec 2026. Rolling windows set by npm.")


def dependents(f):
    names = [name.split("/")[1] for name in DATA["scope_dependents"]]
    f.title("Its known dependents are its siblings")
    f.text(LEFT, 142, f"{len(names)} packages found that list it as a dependency, all under @smthrs/", 24, color=MUTED,
           limit=RIGHT)
    for i, name in enumerate(names):
        a = f.on(0, 0.4 + i * 0.07)
        x, y = LEFT + (i % 6) * 194, 178 + (i // 6) * 64
        hot = name in ("keys", "step-cache") and f.on(1) or 0
        fill = TINT if hot > 0.5 else CARD
        f.box(x, y, x + 182, y + 50, fill, TEAL if hot > 0.5 else RULE, a, 8)
        size = 18 if width(name, "medium", 18) < 162 else 15
        f.text(x + 91, y + 32, name, size, "medium", ground=fill, a=a, align="center", limit=x + 176)
    b = f.on(1)
    f.text(LEFT, 430, "keys", 26, "semi", TEAL, a=b)
    f.text(250, 430, "derives flow keys from a canonical document", 24, a=b, limit=RIGHT)
    f.text(LEFT, 474, "step-cache", 26, "semi", TEAL, a=b)
    f.text(250, 474, "imports it where cached step results are admitted", 24, a=b, limit=RIGHT)
    f.text(LEFT, 532, f"The registry counts {OURS['dependents']} dependents. We could not identify the other one.", 22,
           color=MUTED, a=f.on(1, 0.6), limit=RIGHT)
    f.source("Sources: npm manifests and the rc.29 source of keys and step-cache, 25 Dec 2026.")


def competition(f):
    f.title("The established RFC 8785 packages are far larger")
    f.text(LEFT, 136, "npm downloads in the last month, log scale", 22, color=MUTED)
    x = lambda value: 380 + (math.log10(value) - 4) / 4 * 620
    for power, label in ((4, "10K"), (5, "100K"), (6, "1M"), (7, "10M"), (8, "100M")):
        f.line([(x(10 ** power), 168), (x(10 ** power), 500)], RULE, thick=1)
        f.text(x(10 ** power), 528, label, 18, color=MUTED, align="center")
    f.text(RIGHT, 528, "dependents", 18, color=MUTED, align="right")
    ranked = sorted(DATA["packages"].items(), key=lambda item: -item[1]["monthly"])
    for row, (name, stats) in enumerate(ranked):
        y = 206 + row * 80
        ours = name == "@smthrs/canonical"
        color = TEAL if ours else INK
        a = f.on(0, 0.2 + row * 0.25)
        f.text(LEFT, y + 8, name, 22, "semi" if ours else "medium", color, a=a, limit=360)
        f.line([(380, y), (x(stats["monthly"]), y)], RULE, a, 3)
        end = x(stats["monthly"])
        if a > 0.02:
            f.draw.ellipse((end - 10, y - 10, end + 10, y + 10), color)
        value = stats["monthly"]
        label = f"{value / 1e6:.1f}M" if value >= 1e6 else f"{value:,}"
        f.text(end + 20, y + 8, label, 22, "semi", color, a=a, limit=1100)
        f.text(RIGHT, y + 8, f"{stats['dependents']}", 22, "medium", color, a=a, align="right")
    f.source("Source: registry.npmjs.org search records, 25 Dec 2026. Each peer's README names RFC 8785.")


def niche(f):
    f.title("What it adds: the check lives in an Effect Schema")
    f.box(LEFT, 150, 624, 420, CARD, RULE)
    f.text(96, 200, "Typical peer", 24, "semi", MUTED, CARD)
    f.text(96, 262, "canonicalize(value)", 26, "mono", ground=CARD)
    f.text(96, 322, "Returns an ordinary string.", 24, ground=CARD, limit=608)
    a = f.on(0, 0.7)
    f.box(656, 150, RIGHT, 420, TINT, TEAL, a)
    f.text(688, 200, "This package", 24, "semi", TEAL, TINT, a)
    f.text(688, 262, "Schema.decode…(Canonical)", 26, "mono", ground=TINT, a=a, limit=RIGHT - 16)
    f.text(688, 322, "Returns a branded string, or a", 24, ground=TINT, a=a, limit=RIGHT - 16)
    f.text(688, 356, "schema error for bad values.", 24, ground=TINT, a=a, limit=RIGHT - 16)
    f.text(LEFT, 486, "It suits code already built on Effect.", 28, "semi", a=f.on(0, 1.4))
    f.text(LEFT, 528, "The peer packages do not need Effect installed.", 24, color=MUTED, a=f.on(0, 1.4))
    f.source("Sources: src/Canonical.ts at e2e968a; peer README files on npm.")


def missing(f):
    f.title("What we could not find out")
    rows = [
        ("Unique users", "not published by npm"),
        ("Download history", "npm's downloads API was unreachable here, so no growth curve"),
        ("Installs from this repository", "no public count"),
        ("Stars and issues", "GitHub's API was unreachable here"),
    ]
    for i, (name, why) in enumerate(rows):
        a, y = f.on(0, 0.2 + i * 0.35), 176 + i * 78
        f.line([(LEFT, y + 34), (RIGHT, y + 34)], RULE, a, 1)
        f.text(LEFT, y + 8, name, 25, "semi", a=a, limit=440)
        f.text(450, y + 8, why, 23, color=GOLD, a=a, limit=RIGHT)
    f.source("Checked 25 Dec 2026.")


def closing(f):
    f.text(LEFT, 170, "Where it stands", 52, "bold")
    rows = [
        "Real use exists, inside the Smithers family of packages.",
        "No outside dependent turned up in our search.",
        "This repository is a 0.1.0 snapshot. npm carries the moving line.",
    ]
    for i, text in enumerate(rows):
        a = f.on(0, 0.3 + i * 0.7)
        y = 262 + i * 88
        if a > 0.02:
            f.draw.rectangle((LEFT, y - 28, LEFT + round(6 * ease(a)), y + 12), TEAL)
        f.text(LEFT + 28, y, text, 30, "medium", ground=PAPER, a=a, limit=RIGHT)


FILM = Film("state", [
    (opening, [
        "Who uses the canonical JSON package from Smithers? Here is the record on 25 December 2026.",
        "It turns equal data into one exact string, so equal data gets one digest.",
    ]),
    (lines, [
        "This repository was split out of the Smithers monorepo in August, and its version is still 0.1.0.",
        "The npm package with the same name ships from the monorepo: 19 release candidates since 9 October.",
    ]),
    (downloads, [
        "npm reports about 18,000 downloads in the last month, for the monorepo's package.",
        "That is activity, not a head count.",
    ]),
    (dependents, [
        "We found 18 packages that depend on it, and all 18 are its own siblings.",
        "In keys and step-cache, two spellings of one value have to match.",
    ]),
    (competition, [
        "The general-purpose alternative, canonicalize, had 32 million downloads and 745 dependents.",
    ]),
    (niche, [
        "This package's difference is that validation and typing come through an Effect Schema.",
    ]),
    (missing, [
        "Some figures are unavailable, so this video shows no user count and no download growth.",
    ]),
    (closing, [
        "So adoption is real but internal, and the npm line is the one moving forward.",
    ]),
])
