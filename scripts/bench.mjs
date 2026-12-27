// Run after pnpm run build. Pass --smoke for a shorter check of every case.
import assert from "node:assert/strict"
import { performance } from "node:perf_hooks"
import * as Schema from "effect/Schema"
import { Canonical } from "../dist/esm/index.js"

const render = Schema.decodeUnknownSync(Canonical)
const parse = Schema.encodeUnknownSync(Canonical)
const attempt = Schema.decodeUnknownResult(Canonical)
const smoke = process.argv.includes("--smoke")
const records = []
const add = (name, run, expected, batch = 10) => {
  assert.deepEqual(run(), expected, name)
  records.push({ name, run, expected, batch: smoke ? 1 : batch, times: [] })
}

// Native stringification only serves as an oracle for values already in canonical order.
const names = Array.from({ length: 512 }, (_, i) => "field" + String(i).padStart(3, "0"))
const entries = names.map((key, index) => [key, index])
const sorted = Object.fromEntries(entries)
const reversed = Object.fromEntries(entries.toReversed())
add("wide reverse-ordered record", () => render(reversed), JSON.stringify(sorted))
const values = Array.from({ length: 2048 }, (_, i) => i % 2 ? i / 3 : -i * 1e-10)
add("dense numeric vector", () => render(values), JSON.stringify(values))
const escaped = '🌿\n\t"\\文\u0000'.repeat(2048)
add("mixed UTF-8 and controls", () => render(escaped), JSON.stringify(escaped))
const shared = { id: 1, tags: ["first", "second"] }
const graph = Array(128).fill(shared)
add("shared subtrees", () => render(graph), JSON.stringify(graph))
const hooks = Array(256).fill({ toJSON: key => key })
add("index-dependent replacements", () => render(hooks), JSON.stringify(hooks.map((_, i) => String(i))))
const sparseRecord = Object.fromEntries(entries.map(([name, i]) => [name, i % 8 ? undefined : i]))
add("object with mostly omitted members", () => render(sparseRecord), JSON.stringify(sparseRecord))
const nested = Array.from({ length: 80 }).reduce(value => ({ inner: value }), true)
add("deep single-child document", () => render(nested), JSON.stringify(nested))
const wire = JSON.stringify(graph)
add("parse a canonical document", () => parse(wire), graph, 50)
const invalid = [...values, Infinity]
add("late nonfinite number rejection", () => attempt(invalid)._tag, "Failure")

// Interleave cases to distribute runtime drift. Validate the final value of
// every batch outside the timed region, including during warmup.
const warmup = smoke ? 1 : 5
const rounds = smoke ? 3 : 30
for (let round = -warmup; round < rounds; round++) {
  for (const row of records) {
    const start = performance.now()
    let value
    for (let i = 0; i < row.batch; i++) value = row.run()
    const elapsed = performance.now() - start
    assert.deepEqual(value, row.expected, row.name)
    if (round >= 0) row.times.push(elapsed * 1000 / row.batch)
  }
}
console.table(records.map(({ name, times }) => {
  times.sort((a, b) => a - b)
  const percentile = p => times[Math.ceil(p * times.length) - 1].toFixed(2)
  return { name, samples: times.length, p50_us: percentile(0.5), p95_us: percentile(0.95) }
}))
