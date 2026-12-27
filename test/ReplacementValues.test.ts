import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const render = Schema.decodeUnknownSync(Canonical)
const issue = (value: unknown) => Effect.runSync(Effect.flip(Schema.decodeUnknownEffect(Canonical)(value)))
const replace = (value: unknown) => ({ toJSON: () => value })

describe("selecting the replacement representation", () => {
  it("calls an inherited class hook with access to the instance's private fields", () => {
    class Item {
      #id = 17
      toJSON(key: string) {
        return { key, id: this.#id }
      }
    }
    expect(render({ order: new Item() })).toBe("{\"order\":{\"id\":17,\"key\":\"order\"}}")
  })
  it("uses a non-enumerable hook without walking the original object's fields", () => {
    const value = Object.defineProperty({ unavailable: Infinity }, "toJSON", { value: () => 42 })
    expect(render(value)).toBe("42")
  })
  it("treats a non-callable toJSON key as ordinary sortable data", () => {
    expect(render({ z: false, toJSON: { b: 1, a: 2 } })).toBe("{\"toJSON\":{\"a\":2,\"b\":1},\"z\":false}")
  })
  it("an own null toJSON member shadows a callable inherited hook", () => {
    const value = Object.assign(Object.create(replace("inherited")), { toJSON: null, id: 2 })
    expect(render(value)).toBe("{\"id\":2,\"toJSON\":null}")
  })
  it("passes exactly one key argument to an object hook", () => {
    const value = {
      toJSON(...args: Array<unknown>) {
        return args
      }
    }
    expect(render({ "": value, nested: [value] })).toBe("{\"\":[\"\"],\"nested\":[[\"0\"]]}")
  })
  it("resolves a chain of replacements under the same original member name", () => {
    const key = { toJSON: (k: string) => k }
    expect(render({ member: replace(replace(key)) })).toBe("{\"member\":\"member\"}")
  })
  it("a replacement array gives its members fresh decimal index contexts", () => {
    const key = { toJSON: (k: string) => k }
    expect(render({ items: replace([key, key]) })).toBe("{\"items\":[\"0\",\"1\"]}")
  })
  it("a hook can supply a dense replacement for an otherwise sparse array", () => {
    const value = Object.assign(new Array(3), { toJSON: () => ["ok"] })
    expect(render(value)).toBe("[\"ok\"]")
  })
  it("rejects sparse arrays introduced by a replacement even in an originally dense list", () => {
    expect(issue([replace(new Array(2))]).message).toContain("Sparse array")
  })
  it("an invalid Date uses its standard null representation", () => {
    expect(render({ date: new Date(Number.NaN) })).toBe("{\"date\":null}")
  })
  it("a root hook returning undefined fails instead of producing an empty document", () => {
    expect(issue(replace(undefined)).message).toContain("not valid JSON")
  })
  it("false, zero and empty string replacement values are retained", () => {
    expect(render({ flag: replace(false), count: replace(0), name: replace("") })).toBe(
      "{\"count\":0,\"flag\":false,\"name\":\"\"}"
    )
  })
  it("a hook returning a JSON fragment still produces an escaped string", () => {
    expect(render(replace("{\"b\":1}"))).toBe("\"{\\\"b\\\":1}\"")
  })
  it("a function in an array is skipped without invoking its own hook", () => {
    let invoked = false
    const item = Object.assign(() => null, {
      toJSON() {
        invoked = true
        return 2
      }
    })
    expect(render([1, item, 3])).toBe("[1,3]")
    expect(invoked).toBe(false)
  })
  it("a function-valued member is rejected even when the function defines toJSON", () => {
    const item = Object.assign(() => null, { toJSON: () => 2 })
    expect(issue({ item }).message).toContain("A function is not a JSON member")
  })
  it("a callable returned by an object hook without a further hook represents a missing value", () => {
    const item = replace(() => 2)
    expect(render({ item, list: [item] })).toBe("{\"list\":[null]}")
  })
})

describe("replacement evaluation and recovery", () => {
  it("traverses a replacement's ordinary members in canonical order", () => {
    const seen: Array<string> = []
    const item = {
      toJSON: (key: string) => {
        seen.push(key)
        return key
      }
    }
    expect(render(replace({ z: item, a: item }))).toBe("{\"a\":\"a\",\"z\":\"z\"}")
    expect(seen).toEqual(["a", "z"])
  })
  it("a shared hook may produce an omitted member, a null element and a retained member", () => {
    const item = { toJSON: (key: string) => key === "keep" ? 1 : undefined }
    expect(render({ omit: item, list: [item], keep: item })).toBe("{\"keep\":1,\"list\":[null]}")
  })
  it("rehydrates a shared replacement for each occurrence instead of memoizing prior output", () => {
    let serial = 0
    const value = { toJSON: () => ({ id: ++serial }) }
    expect(render([value, value])).toBe("[{\"id\":1},{\"id\":2}]")
  })
  it("rejects a two-hook cycle without exhausting the call stack", () => {
    const a = { toJSON: (): unknown => b }
    const b = replace(a)
    expect(issue(a).message).toContain("Circular reference")
  })
  it("detects a reference to an ancestor reached through a replacement list", () => {
    const parent: Record<string, unknown> = {}
    parent.child = replace([parent])
    expect(issue(parent).message).toContain("Circular reference")
  })
  it("a hook can remove an otherwise cyclic back-reference", () => {
    const input: Record<string, unknown> = { toJSON: () => ({ value: 1 }) }
    input.self = input
    expect(render(input)).toBe("{\"value\":1}")
  })
  it("returns a typed issue if resolving the toJSON property itself throws", () => {
    const input = {
      get toJSON() {
        throw new Error("hook lookup failed")
      }
    }
    const error = issue(input)
    expect(error._tag).toBe("SchemaError")
    expect(error.message).toContain("hook lookup failed")
  })
  it("an exception in a nested replacement aborts before the next sibling hook", () => {
    let later = false
    const input = {
      a: replace({
        toJSON() {
          throw new Error("stop")
        }
      }),
      z: {
        toJSON() {
          later = true
          return 1
        }
      }
    }
    expect(issue(input)._tag).toBe("SchemaError")
    expect(later).toBe(false)
  })
  it("the same object can be decoded after a previously failing hook is repaired", () => {
    let ready = false
    const value = { toJSON: () => ready ? { ok: true } : Infinity }
    expect(issue(value).message).toContain("Infinity is not allowed")
    ready = true
    expect(render(value)).toBe("{\"ok\":true}")
  })
})
