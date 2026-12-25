// Counts real calls inside the unmodified source while one document is decoded.
// V8's precise coverage does the counting, so nothing in src/ is patched.
// Copy into a checkout of smithersai/effect-cannonical and run `node trace.mjs`.
import { Canonical } from "@smthrs/canonical"
import { Schema } from "effect"
import { Session } from "node:inspector/promises"

export const makeRequest = () => ({
  "\ufb33": "dalet",
  "\u{1f602}": "smiley",
  at: new Date("2026-12-18T20:33:15Z"),
  tags: ["b", "a"],
  skip: undefined
})

const decode = Schema.decodeUnknownSync(Canonical)
const session = new Session()
session.connect()
await session.post("Profiler.enable")

const measure = async (run) => {
  await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: false })
  await session.post("Profiler.takePreciseCoverage")
  const output = run()
  const { result } = await session.post("Profiler.takePreciseCoverage")
  await session.post("Profiler.stopPreciseCoverage")
  const calls = {}
  for (const script of result.filter((entry) => entry.url.includes("/src/"))) {
    for (const fn of script.functions) {
      if (fn.functionName !== "") calls[fn.functionName] = (calls[fn.functionName] ?? 0) + fn.ranges[0].count
    }
  }
  return { output, calls }
}

const refuse = (value) => {
  try {
    return decode(value)
  } catch (error) {
    return `${error.name}: ${error.message}`
  }
}

const cycle = {}
cycle.self = cycle
const accepted = await measure(() => decode(makeRequest()))
const refusals = {
  "NaN": refuse({ width: NaN }),
  "lone surrogate": refuse({ name: "\ud83d" }),
  "cycle": refuse(cycle),
  "bigint": refuse({ id: 1n }),
  "toJSON mints a lone surrogate": refuse({ toJSON: () => "\udead" })
}
console.log(JSON.stringify(
  {
    node: process.version,
    output: accepted.output,
    utf8Bytes: Buffer.byteLength(accepted.output),
    calls: accepted.calls,
    unitOrder: Object.keys(JSON.parse(accepted.output)),
    codePointOrder: Object.keys(JSON.parse(accepted.output)).sort((a, b) => a.codePointAt(0) - b.codePointAt(0)),
    refusals
  },
  null,
  2
))
