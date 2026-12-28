import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = new URL("../", import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), "utf8")
const { scripts } = JSON.parse(read("package.json"))
/** The output blocks in the README, in the order of the commands below. A block may leave out the first rows. */
const shown = [...read("README.md").matchAll(/^```text\n(.*?)^```$/gms)].map((block) => block[1])

const commands = [["compare", 0], ["ingest", 1], ["replay", 0]] as const

// Runs the command behind each package script, so the README, the scripts and the output cannot drift apart.
for (const [index, [name, status]] of commands.entries()) {
  test(`pnpm run ${name} prints expected/${name}.txt and exits ${status}`, () => {
    const [runner, ...args] = scripts[name].split(" ")
    assert.equal(runner, "tsx")
    const result = spawnSync(process.execPath, ["--import", "tsx", ...args], {
      cwd: fileURLToPath(root),
      encoding: "utf8"
    })
    const expected = read(`expected/${name}.txt`)
    assert.equal(result.stderr, "")
    assert.equal(result.stdout, expected)
    assert.equal(result.status, status)
    assert.ok(expected.endsWith(shown[index]!), `README.md does not show the end of expected/${name}.txt`)
  })
}
