import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const script = fileURLToPath(new URL("../scripts/circular.mjs", import.meta.url))

const manifest = {
  name: "fixture",
  type: "module",
  sideEffects: [],
  exports: { "./*": "./src/*.ts" },
  dependencies: { effect: "*" }
}

/** Runs the check in a throwaway package holding the given `src` modules. */
const check = (modules: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "canonical-circular-"))
  try {
    mkdirSync(join(root, "src"))
    writeFileSync(join(root, "package.json"), JSON.stringify(manifest))
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { verbatimModuleSyntax: true } }))
    for (const [name, source] of Object.entries(modules)) writeFileSync(join(root, "src", name), source)
    const { status, stderr } = spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8" })
    return { status, stderr }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe("circular dependency check", () => {
  it.each([
    ["an acyclic graph", {
      "a.ts": "import \"./b.ts\"\nimport \"./c.ts\"",
      "b.ts": "import \"./c.ts\"",
      "c.ts": "import \"effect/Schema\"\nimport \"node:path\""
    }],
    ["a cycle that only exists in types", {
      "a.ts": "import type { B } from \"./b.ts\"\nexport type A = B | 1",
      "b.ts": "export type { A } from \"./a.ts\"\nexport type B = 2"
    }]
  ])("accepts %s", (_name, modules) => {
    expect(check(modules)).toEqual({ status: 0, stderr: "" })
  })

  it.each([
    ["side-effect imports", "import \"./b.ts\"", "export * from \"./a.ts\""],
    ["a dynamic import", "export const a = () => import(\"./b.ts\")", "import \"./a.ts\""],
    ["the package's own name", "import \"fixture/b\"", "import \"fixture/a\""],
    // `verbatimModuleSyntax` drops the binding but still emits the import.
    [
      "an inline type import",
      "import { type B } from \"./b.ts\"\nexport type A = B",
      "import \"./a.ts\"\nexport type B = 1"
    ]
  ])("reports a cycle through %s", (_name, a, b) => {
    expect(check({ "a.ts": a, "b.ts": b })).toEqual({
      status: 1,
      stderr: "Circular dependencies found\n[ [ 'a.ts', 'b.ts' ] ]\n"
    })
  })

  it("rejects an empty source tree instead of reporting an acyclic package", () => {
    const { status, stderr } = check({})
    expect(status).toBe(1)
    expect(stderr).toContain("No TypeScript modules")
  })

  it("fails on an import that resolves nowhere instead of skipping it", () => {
    const { status, stderr } = check({ "a.ts": "import \"./missing.ts\"" })
    expect(status).toBe(1)
    expect(stderr).toContain("Could not resolve \"./missing.ts\"")
  })
})
