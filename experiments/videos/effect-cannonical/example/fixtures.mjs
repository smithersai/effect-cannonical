// Compares output bytes with the public JCS vectors from cyberphone/json-canonicalization.
// The vectors are not vendored: see README.md for the download command.
// Copy into a checkout and run `node fixtures.mjs <directory>`.
import { Canonical } from "@smthrs/canonical"
import { Schema } from "effect"
import { readFileSync } from "node:fs"

const directory = process.argv[2]
const decode = Schema.decodeUnknownSync(Canonical)
const names = ["arrays", "french", "structures", "unicode", "values", "weird"]
const results = Object.fromEntries(names.map((name) => {
  const input = JSON.parse(readFileSync(`${directory}/${name}.input.json`, "utf8"))
  const expected = readFileSync(`${directory}/${name}.output.json`)
  return [name, Buffer.from(decode(input)).equals(expected)]
}))
console.log(JSON.stringify(results, null, 2))
if (Object.values(results).includes(false)) process.exitCode = 1
