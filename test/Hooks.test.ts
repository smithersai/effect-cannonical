import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const decode = (value: unknown): string => Effect.runSync(Schema.decodeUnknownEffect(Canonical)(value))

const decodeFailure = (value: unknown) => Effect.runSync(Effect.flip(Schema.decodeUnknownEffect(Canonical)(value)))

const encodeFailure = (document: unknown) =>
  Effect.runSync(Effect.flip(Schema.encodeUnknownEffect(Canonical)(document)))

const callable = (toJSON: (key: string) => unknown) => Object.assign(() => undefined, { toJSON })

/** Installs a bigint hook only while `run` executes. */
const withBigIntHook = <A>(toJSON: (key: string) => unknown, run: () => A): A => {
  const original = Object.getOwnPropertyDescriptor(BigInt.prototype, "toJSON")
  Object.defineProperty(BigInt.prototype, "toJSON", { configurable: true, value: toJSON })
  try {
    return run()
  } finally {
    Reflect.deleteProperty(BigInt.prototype, "toJSON")
    if (original !== undefined) Object.defineProperty(BigInt.prototype, "toJSON", original)
  }
}

describe("callable toJSON", () => {
  it("reads the hook only once and passes its original receiver", () => {
    let reads = 0
    const value = Object.defineProperty(() => undefined, "toJSON", {
      get() {
        reads++
        return function(this: unknown) {
          return { receiver: this === value }
        }
      }
    })
    expect(decode(value)).toBe("{\"receiver\":true}")
    expect(reads).toBe(1)
  })

  it("sorts the members of the result", () => {
    expect(decode(callable(() => ({ b: 1, a: 2 })))).toBe("{\"a\":2,\"b\":1}")
  })

  it.each([
    ["NaN", Number.NaN, "NaN is not allowed"],
    ["a lone surrogate", "\ud800", "Lone surrogate is not allowed"]
  ])("rejects %s returned by the hook", (_name, result, message) => {
    const error = decodeFailure(callable(() => result))
    expect(error._tag).toBe("SchemaError")
    expect(error.message).toContain(message)
  })

  it("passes the property name when an object hook returns a callable", () => {
    const inner = callable((key) => ({ z: 1, key }))
    expect(decode({ outer: { toJSON: () => inner } })).toBe("{\"outer\":{\"key\":\"outer\",\"z\":1}}")
  })
})

describe("bigint toJSON", () => {
  it("passes the key and sorts the result in objects and arrays", () => {
    const document = withBigIntHook((key) => ({ z: 1, key }), () => decode({ n: 1n, list: [2n] }))
    expect(document).toBe("{\"list\":[{\"key\":\"0\",\"z\":1}],\"n\":{\"key\":\"n\",\"z\":1}}")
  })

  it("rejects a hook that returns another bigint", () => {
    const error = withBigIntHook(() => 2n, () => decodeFailure(1n))
    expect(error._tag).toBe("SchemaError")
    expect(error.message).toContain("Do not know how to serialize a BigInt")
  })
})

describe("encoding malformed text", () => {
  it.each(["", "{", "undefined"])("fails with a schema error for %j", (document) => {
    expect(encodeFailure(document)._tag).toBe("SchemaError")
  })

  it("still parses a canonical document", () => {
    expect(Schema.encodeUnknownSync(Canonical)(decode({ b: 2, a: 1 }))).toEqual({ a: 1, b: 2 })
  })
})
