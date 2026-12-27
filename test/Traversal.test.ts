import * as Schema from "effect/Schema"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const render = Schema.decodeUnknownSync(Canonical)
const neverRead = (): never => {
  throw new Error("unexpected read")
}

describe("member selection and visit order", () => {
  it("reads getters in sorted-key order even when integer indices enumerate first", () => {
    const seen: Array<string> = []
    const input = {}
    for (const name of ["2", "z", "10", "a"]) {
      Object.defineProperty(input, name, {
        enumerable: true,
        get() {
          seen.push(name)
          return name
        }
      })
    }
    render(input)
    expect(seen).toEqual(["10", "2", "a", "z"])
  })
  it("fully traverses a child before evaluating its next sibling", () => {
    const seen: Array<string> = []
    const input = {
      get a() {
        seen.push("a")
        return {
          get inner() {
            seen.push("inner")
            return 1
          }
        }
      },
      get b() {
        seen.push("b")
        return 2
      }
    }
    expect(render(input)).toBe("{\"a\":{\"inner\":1},\"b\":2}")
    expect(seen).toEqual(["a", "inner", "b"])
  })
  it("reads a value-producing getter once per occurrence", () => {
    let reads = 0
    const value = {
      get index() {
        return ++reads
      }
    }
    expect(render({ z: value, a: value })).toBe("{\"a\":{\"index\":1},\"z\":{\"index\":2}}")
    expect(reads).toBe(2)
  })
  it("does not evaluate inherited enumerable data accessors", () => {
    const base = {
      get inherited() {
        return neverRead()
      }
    }
    const child = Object.assign(Object.create(base), { visible: 1 })
    expect(render(child)).toBe("{\"visible\":1}")
  })
  it("excludes own non-enumerable accessors even when they would throw", () => {
    const value = Object.defineProperty({ ok: true }, "hidden", { get: neverRead })
    expect(render(value)).toBe("{\"ok\":true}")
  })
  it("does not evaluate symbol-named getters while discovering members", () => {
    const value = {
      get [Symbol("metadata")]() {
        return neverRead()
      },
      name: "record"
    }
    expect(render(value)).toBe("{\"name\":\"record\"}")
  })
  it("snapshots the member list before an earlier getter adds a property", () => {
    const value: Record<string, unknown> = {
      get a() {
        value.b = 2
        return 1
      }
    }
    expect(render(value)).toBe("{\"a\":1}")
    expect(render(value)).toBe("{\"a\":1,\"b\":2}")
  })
  it("reads the current value of a later member after an earlier getter updates it", () => {
    const value = {
      z: 1,
      get a() {
        this.z = 2
        return 0
      }
    }
    expect(render(value)).toBe("{\"a\":0,\"z\":2}")
  })
  it("omits a member deleted before its turn without leaving an extra comma", () => {
    const value: Record<string, unknown> = {
      a: 1,
      get b() {
        Reflect.deleteProperty(value, "c")
        return 2
      },
      c: 3,
      d: 4
    }
    expect(render(value)).toBe("{\"a\":1,\"b\":2,\"d\":4}")
  })
  it("does not change enumeration order or descriptors on the caller's frozen input", () => {
    const input = Object.freeze({ z: Object.freeze([3, 1]), a: 0 })
    const before = Object.getOwnPropertyDescriptors(input)
    expect(render(input)).toBe("{\"a\":0,\"z\":[3,1]}")
    expect(Object.keys(input)).toEqual(["z", "a"])
    expect(Object.getOwnPropertyDescriptors(input)).toEqual(before)
  })
  it("ignores valueOf and string coercion when walking class instance fields", () => {
    class Row {
      value = 7
      valueOf() {
        return neverRead()
      }
      toString() {
        return neverRead()
      }
    }
    expect(render(new Row())).toBe("{\"value\":7}")
  })
  it("a cycle through an excluded field has no effect on the visible tree", () => {
    const value = { name: "parent" }
    Object.defineProperty(value, "back", { value })
    expect(render(value)).toBe("{\"name\":\"parent\"}")
  })
  it("validates only keys that will be included in the document", () => {
    expect(render({ ["\ud800"]: undefined, ok: 1 })).toBe("{\"ok\":1}")
  })
  it("keeps empty containers when all their children are omitted", () => {
    expect(render({ a: { x: undefined, y: Symbol() }, b: [() => 1] })).toBe("{\"a\":{},\"b\":[]}")
  })
})

describe("indexed traversal", () => {
  it("an array's enumerable custom properties are not JSON elements", () => {
    const value = Object.assign([2, 1], { label: "ignored", "01": "not an index" })
    expect(render(value)).toBe("[2,1]")
  })
  it("reads non-enumerable own indices in a dense array", () => {
    const value = [1, 2]
    Object.defineProperty(value, "1", { enumerable: false })
    expect(render(value)).toBe("[1,2]")
  })
  it("array holes are still missing when an inherited index supplies a value", () => {
    const value = new Array(1)
    Object.setPrototypeOf(value, Object.create(Array.prototype, { 0: { value: 42 } }))
    expect(value[0]).toBe(42)
    expect(() => render(value)).toThrow("Sparse array")
  })
  it("snapshots array length before a getter appends another element", () => {
    const value = [0]
    Object.defineProperty(value, "0", {
      get() {
        value.push(2)
        return 1
      }
    })
    expect(render(value)).toBe("[1]")
    expect(value.length).toBe(2)
  })
  it("checks presence as it visits so a getter can fill the next slot", () => {
    const value = new Array<number>(2)
    Object.defineProperty(value, "0", {
      get() {
        value[1] = 2
        return 1
      }
    })
    expect(render(value)).toBe("[1,2]")
  })
  it("detects a hole introduced by an earlier element getter", () => {
    const value = [0, 1]
    Object.defineProperty(value, "0", {
      get() {
        Reflect.deleteProperty(value, "1")
        return 0
      }
    })
    expect(() => render(value)).toThrow("Sparse array")
  })
  it("does not consult an overridden array iterator for indexed data", () => {
    const value = ["first", "last"]
    Object.defineProperty(value, Symbol.iterator, { value: neverRead })
    expect(render(value)).toBe("[\"first\",\"last\"]")
  })
  it("a symbol element takes a null slot between ordinary values", () => {
    expect(render(["left", Symbol("ignored"), "right"])).toBe("[\"left\",null,\"right\"]")
  })
  it("skipped function elements do not renumber keys passed to later hooks", () => {
    expect(render([() => 1, undefined, { toJSON: (key: string) => key }])).toBe("[null,\"2\"]")
  })
  it("an ordinary object with length and numeric keys is not treated as a sparse array", () => {
    expect(render({ length: 4, 2: "two", 0: "zero" })).toBe("{\"0\":\"zero\",\"2\":\"two\",\"length\":4}")
  })
  it("an index getter uses the actual array as its receiver", () => {
    const value = [0, 7]
    Object.defineProperty(value, "0", {
      get(this: Array<number>) {
        return this[1]
      }
    })
    expect(render(value)).toBe("[7,7]")
  })
})
