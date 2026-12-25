// Median cost of three layers over the same flat objects, shuffled keys.
// Copy into a checkout of smithersai/effect-cannonical and run `node bench.mjs`.
import { Canonical } from "@smthrs/canonical"
import { canonicalize } from "@smthrs/canonical/internal/canonicalize"
import { Schema } from "effect"

const decode = Schema.decodeUnknownSync(Canonical)
const layers = {
  "JSON.stringify": (value) => JSON.stringify(value),
  "canonicalize()": (value) => canonicalize(value),
  "Canonical decode": (value) => decode(value)
}

// A fixed multiplier visits every index once, in a scrambled but repeatable order.
const build = (size) =>
  Object.fromEntries(
    Array.from({ length: size }, (_, i) => [`key${(i * 7919) % size}`, i % 2 === 0 ? i / 8 : `value ${i}`])
  )

const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]

const rows = [10, 100, 1000, 10000].map((size) => {
  const value = build(size)
  if (Object.keys(value).length !== size) throw new Error("key collision")
  const inner = Math.max(1, Math.round(20000 / size))
  const row = { keys: size }
  for (const [name, run] of Object.entries(layers)) {
    const samples = []
    for (let sample = 0; sample < 41; sample++) {
      const start = process.hrtime.bigint()
      for (let i = 0; i < inner; i++) run(value)
      samples.push(Number(process.hrtime.bigint() - start) / inner / 1000)
    }
    row[name] = Number(median(samples.slice(10)).toFixed(2))
  }
  return row
})
console.log(JSON.stringify({ node: process.version, unit: "microseconds, median of 31 samples", rows }, null, 2))
