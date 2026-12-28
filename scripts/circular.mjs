import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { build } from "esbuild"

const { dependencies, devDependencies, peerDependencies } = JSON.parse(readFileSync("package.json", "utf8"))

// esbuild already owns the release build, and its metafile lists every import
// that can execute: type-only imports are erased exactly as
// `verbatimModuleSyntax` erases them, and an import that resolves nowhere fails
// the check. Declared packages stay external because they cannot import back
// into this one; the package's own name is left to resolve through `exports`,
// since that can.
const { metafile } = await build({
  absWorkingDir: resolve("src"),
  entryPoints: ["./**/*.ts"],
  outdir: "dist",
  bundle: true,
  write: false,
  metafile: true,
  format: "esm",
  platform: "node",
  external: Object.keys({ ...dependencies, ...devDependencies, ...peerDependencies }),
  ignoreAnnotations: true
})

if (Object.keys(metafile.inputs).length === 0) {
  throw new Error("No TypeScript modules found under src")
}

const importsOf = (file) =>
  [...new Set(metafile.inputs[file].imports.filter((edge) => !edge.external).map((edge) => edge.path))].sort()

// Depth first: an import of a module still on the current path closes a cycle.
const circular = []
const path = []
const finished = new Set()
const visit = (file) => {
  if (finished.has(file)) return
  if (path.includes(file)) {
    circular.push(path.slice(path.indexOf(file)))
    return
  }
  path.push(file)
  importsOf(file).forEach(visit)
  path.pop()
  finished.add(file)
}
Object.keys(metafile.inputs).sort().forEach(visit)

if (circular.length > 0) {
  console.error("Circular dependencies found")
  console.error(circular)
  process.exitCode = 1
}
