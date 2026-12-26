import * as Schema from "effect/Schema"
import * as FastCheck from "fast-check"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const decode = Schema.decodeUnknownSync(Canonical)
const key = { toJSON: (name: string) => name }

describe("serialization context", () => {
  it("rejects a single missing slot", () => {
    expect(() => decode(new Array(1))).toThrow("Sparse array")
  })
  it("rejects a missing slot inside a nested array", () => {
    expect(() => decode({ list: [new Array(1)] })).toThrow("Sparse array")
  })
  it("distinguishes holes from explicit undefined", () => {
    expect(decode([undefined])).toBe("[null]")
  })
  it("passes the empty key at the root", () => {
    expect(decode(key)).toBe("\"\"")
  })
  it("passes the original property name before escaping", () => {
    const name = "quoted\"key"
    expect(decode({ [name]: key })).toBe(JSON.stringify({ [name]: name }))
  })
  it("passes decimal indices for repeated values", () => {
    expect(decode([key, key])).toBe("[\"0\",\"1\"]")
  })
  it("uses the nearest container key", () => {
    expect(decode([{ inner: key }])).toBe("[{\"inner\":\"inner\"}]")
  })
  it("omits an object member whose hook returns undefined", () => {
    expect(decode({ z: 1, a: { toJSON: () => undefined } })).toBe("{\"z\":1}")
  })
  it("preserves slots when a hook returns undefined", () => {
    expect(decode([1, { toJSON: () => undefined }, 3])).toBe("[1,null,3]")
  })
  it("treats a symbol returned from a member hook like a symbol member", () => {
    expect(decode({ x: { toJSON: () => Symbol("x") } })).toBe("{}")
  })
  it("keeps the position of every present index and rejects each deleted index", async () => {
    await FastCheck.assert(
      FastCheck.property(FastCheck.integer({ min: 1, max: 40 }), FastCheck.nat(), (length, seed) => {
        const values: Array<typeof key> = Array.from({ length }, () => key)
        expect(decode(values)).toBe(JSON.stringify(values))
        Reflect.deleteProperty(values, String(seed % length))
        expect(() => decode(values)).toThrow("Sparse array")
      }),
      { numRuns: 250, seed: 1225 }
    )
  })
})

describe("shared references", () => {
  it("serializes a shared object in both sibling branches", () => {
    const shared = { value: 1 }
    expect(decode({ left: [shared], right: [shared] })).toBe(
      "{\"left\":[{\"value\":1}],\"right\":[{\"value\":1}]}"
    )
  })
})
