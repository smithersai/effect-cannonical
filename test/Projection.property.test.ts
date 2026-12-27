import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const render = Schema.decodeUnknownSync(Canonical)
const parse = Schema.encodeUnknownSync(Canonical)
const config = { numRuns: Number(process.env.FC_NUM_RUNS ?? 100), seed: Number(process.env.FC_SEED ?? 20261227) }
const cells = fc.array(fc.constantFrom("value", "skip", "missing", "symbol", "hook"), { maxLength: 60 })
const text = fc.string({ unit: "binary" }).filter(value => !(/[\ud800-\udfff]/u.test(value)))
const memberNames = fc.uniqueArray(text, { maxLength: 24 })

it("projects generated array cells without renumbering later hook arguments", async () => {
  await fc.assert(
    fc.property(cells, types => {
      const input = types.map((type, index) => {
        switch (type) {
          case "skip":
            return () => index
          case "missing":
            return undefined
          case "symbol":
            return Symbol()
          case "hook":
            return { toJSON: (key: string) => key }
          default:
            return index
        }
      })
      const expected: Array<number | string | null> = []
      types.forEach((type, i) => {
        if (type !== "skip") expected.push(type === "hook" ? String(i) : type === "value" ? i : null)
      })
      expect(parse(render(input))).toEqual(expected)
    }),
    config
  )
})

it("omitting generated member subsets does not change how remaining members are ordered", async () => {
  await fc.assert(
    fc.property(memberNames, fc.array(fc.boolean()), (names, keep) => {
      const input = Object.fromEntries(names.map((name, i) => [name, { toJSON: () => keep[i] ? i : undefined }]))
      const projected = Object.fromEntries(names.flatMap((name, i) => keep[i] ? [[name, i]] : []))
      expect(render(input)).toBe(render(projected))
    }),
    config
  )
})

it("visits each generated enumerable accessor exactly once in canonical order", async () => {
  await fc.assert(
    fc.property(memberNames, names => {
      const seen: Array<string> = []
      const record = {}
      for (const name of names) {
        if (name === "toJSON") continue
        Object.defineProperty(record, name, {
          enumerable: true,
          get() {
            seen.push(name)
            return name
          }
        })
      }
      render(record)
      expect(seen).toEqual(names.filter(n => n !== "toJSON").sort())
    }),
    config
  )
})

it("single-level hooks receive generated property names before JSON escaping", async () => {
  await fc.assert(
    fc.property(memberNames, names => {
      const key = { toJSON: (name: string) => name }
      const input = Object.fromEntries(names.map(name => [name, key]))
      expect(parse(render(input))).toEqual(Object.fromEntries(names.map(name => [name, name])))
    }),
    config
  )
})

it("a shared acyclic record and independent copies have identical representations", async () => {
  await fc.assert(
    fc.property(fc.array(fc.integer()), fc.integer({ min: 1, max: 20 }), (ids, count) => {
      const row = { ids, count }
      const shared = Array(count).fill(row)
      const copies = Array.from({ length: count }, () => ({ count, ids: [...ids] }))
      expect(render(shared)).toBe(render(copies))
    }),
    config
  )
})

it("introducing a back edge into any generated ancestor path fails until the edge is removed", async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 24 }), fc.nat(), (depth, choice) => {
      const path: Array<Record<string, unknown>> = [{}]
      for (let i = 0; i < depth; i++) {
        const child = {}
        path[i]!.next = child
        path.push(child)
      }
      const before = render(path[0])
      path[depth]!.parent = path[choice % depth]
      expect(Schema.decodeUnknownResult(Canonical)(path[0])._tag).toBe("Failure")
      Reflect.deleteProperty(path[depth]!, "parent")
      expect(render(path[0])).toBe(before)
    }),
    config
  )
})

it("literal Unicode and fully escaped UTF-16 spellings normalize to the same document", async () => {
  await fc.assert(
    fc.property(text, value => {
      let escaped = "\""
      for (let i = 0; i < value.length; i++) escaped += "\\u" + value.charCodeAt(i).toString(16).padStart(4, "0")
      expect(render(parse(escaped + "\""))).toBe(render(value))
    }),
    config
  )
})

it("UTF-8 transport preserves a generated string including control characters", async () => {
  await fc.assert(
    fc.property(text, value => {
      const bytes = new TextEncoder().encode(render(value))
      const wire = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
      expect(parse(wire)).toBe(value)
    }),
    config
  )
})

it("a document containing several scalar documents is their bracketed concatenation", async () => {
  await fc.assert(
    fc.property(fc.array(fc.oneof(fc.boolean(), text, fc.integer(), fc.constant(null))), values => {
      expect(render(values)).toBe("[" + values.map(v => render(v)).join(",") + "]")
    }),
    config
  )
})

it("normalizing a JSON document after formatting changes preserves its canonical content", async () => {
  await fc.assert(
    fc.property(fc.jsonValue(), fc.integer({ min: 1, max: 10 }), (value, indent) => {
      const parsed = JSON.stringify(value, null, indent)
      expect(render(parse(parsed))).toBe(render(value))
    }),
    config
  )
})
