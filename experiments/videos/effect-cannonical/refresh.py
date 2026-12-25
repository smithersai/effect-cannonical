"""Regenerate data/*.json. Rendering never needs this: the snapshots are committed.

  python3 refresh.py registry
  python3 refresh.py runs --checkout DIR --fixtures DIR --work NEW_EMPTY_DIR

`registry` reads public npm registry endpoints anonymously. `runs` executes the
example scripts, the test suite and two install probes against an installed
checkout of smithersai/effect-cannonical (it copies the examples into it).
"""
import argparse
import datetime
import json
import os
import pathlib
import re
import shutil
import subprocess
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
REGISTRY = "https://registry.npmjs.org/"
PACKAGE = "@smthrs/canonical"
PEERS = ["canonicalize", "json-canonicalize", "@truestamp/canonify"]


def fetch(path):
    with urllib.request.urlopen(REGISTRY + path, timeout=60) as response:
        return json.load(response)


def quoted(name):
    return name.replace("/", "%2F")


def search(text, size):
    return fetch("-/v1/search?" + urllib.parse.urlencode({"text": text, "size": size}))["objects"]


def registry():
    wanted = {}
    for hit in search("canonicalize rfc8785", 40) + search(PACKAGE, 60):
        if hit["package"]["name"] in [PACKAGE, *PEERS]:
            wanted[hit["package"]["name"]] = {
                "monthly": hit["downloads"]["monthly"],
                "weekly": hit["downloads"]["weekly"],
                "dependents": int(hit["dependents"]),
            }
    document = fetch(quoted(PACKAGE))
    releases = [[v, document["time"][v][:10]] for v in document["versions"] if v != "0.0.0-stage"]
    scope = sorted({h["package"]["name"] for h in search(PACKAGE, 60) if h["package"]["name"].startswith("@smthrs/")})
    dependents = []
    for name in scope:
        manifest = fetch(quoted(name) + "/latest")
        if PACKAGE in {**manifest.get("dependencies", {}), **manifest.get("peerDependencies", {})}:
            dependents.append(name)
    return {
        "retrieved": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
        "source": REGISTRY,
        "packages": wanted,
        "tags": {k: document["dist-tags"][k] for k in ("latest", "next")},
        "releases": releases,
        "published_from": document["versions"][document["dist-tags"]["next"]]["repository"],
        "scope_packages_checked": len(scope),
        "scope_dependents": dependents,
    }


def run(command, cwd, ok=True):
    done = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
    if ok and done.returncode:
        raise SystemExit(f"{command} failed:\n{done.stdout}\n{done.stderr}")
    return done


def probe(tarball, folder, effect):
    folder.mkdir()
    (folder / "package.json").write_text('{"name":"probe","private":true,"type":"module"}\n')
    run(["npm", "install", "--ignore-scripts", "--no-audit", "--no-fund", str(tarball), f"effect@{effect}"], folder)
    shutil.copy(HERE / "example/cache-key.mjs", folder)
    done = run(["node", "cache-key.mjs"], folder, ok=False)
    error = re.search(r"\[(ERR_\w+)\]", done.stderr)
    return {"exit": done.returncode, "error": error.group(1) if error else None}


def runs(checkout, fixtures, work):
    for script in (HERE / "example").glob("*.mjs"):
        shutil.copy(script, checkout)
    node = lambda *args: run(["node", *args], checkout).stdout
    suite = run(["pnpm", "exec", "vitest", "--run"], checkout).stdout
    suite = re.sub(r"\x1b\[[0-9;]*m", "", suite)
    effect = json.loads((checkout / "package.json").read_text())["dependencies"]["effect"]
    run(["git", "archive", "--format=tar.gz", "--prefix=package/", "-o", str(work / "archive.tgz"), "HEAD"], checkout)
    run(["pnpm", "run", "build"], checkout)
    run(["pnpm", "pack", "--out", str(work / "packed.tgz")], checkout)
    return {
        "sha": run(["git", "rev-parse", "HEAD"], checkout).stdout.strip(),
        "effect": effect,
        "cache_key": node("cache-key.mjs").splitlines(),
        "trace": json.loads(node("trace.mjs")),
        "bench": json.loads(node("bench.mjs")),
        "fixtures": json.loads(node("fixtures.mjs", str(fixtures))),
        "tests": {
            "passed": int(re.search(r"Tests\s+(\d+) passed", suite).group(1)),
            "summary": re.search(r"Tests\s+(.*)", suite).group(1).strip(),
        },
        "install_probes": {
            "source_archive": probe(work / "archive.tgz", work / "from-archive", effect),
            "built_and_packed": probe(work / "packed.tgz", work / "from-pack", effect),
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=["registry", "runs"])
    for flag in ("--checkout", "--fixtures", "--work"):
        parser.add_argument(flag, type=lambda p: pathlib.Path(p).resolve())
    args = parser.parse_args()
    if args.what == "registry":
        data = registry()
    else:
        os.makedirs(args.work, exist_ok=False)
        data = runs(args.checkout, args.fixtures, args.work)
    (HERE / "data" / f"{args.what}.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
