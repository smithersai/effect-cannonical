import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const envelope = Schema.Struct({ id: Schema.String, payload: Canonical })
const batch = Schema.Array(envelope)
const decode = Schema.decodeUnknownSync(Canonical)
const parse = Schema.encodeUnknownSync(Canonical)

describe("Canonical embedded in Effect schemas", () => {
  it("canonicalizes a selected field while leaving envelope metadata as plain strings", () => {
    const record = Schema.decodeUnknownSync(envelope)({ id: "0042", payload: { z: 2, a: 1 } })
    expect(record).toEqual({ id: "0042", payload: "{\"a\":1,\"z\":2}" })
  })
  it("decodes an array of documents separately rather than merging it into one array document", () => {
    expect(Schema.decodeUnknownSync(Schema.Array(Canonical))([{ b: 2, a: 1 }, null])).toEqual([
      "{\"a\":1,\"b\":2}",
      "null"
    ])
  })
  it("parses each document when an envelope batch is encoded for transport", () => {
    const records = [{ id: "a", payload: "[1,2]" }, { id: "b", payload: "\"hi\"" }]
    expect(Schema.encodeUnknownSync(batch)(records)).toEqual([{ id: "a", payload: [1, 2] }, { id: "b", payload: "hi" }])
  })
  it("a single invalid member identifies its enclosing field in the schema issue", () => {
    const result = Schema.decodeUnknownResult(envelope)({ id: "a", payload: [Infinity] })
    expect(result._tag).toBe("Failure")
    if (result._tag === "Failure") {
      expect(result.failure.message).toContain("payload")
      expect(result.failure.message).toContain("Infinity")
    }
  })
  it("multiple independently invalid document fields survive all-errors parsing", () => {
    const pair = Schema.Struct({ before: Canonical, after: Canonical })
    const result = Schema.decodeUnknownResult(pair, { errors: "all" })({ before: NaN, after: 1n })
    expect(result._tag).toBe("Failure")
    if (result._tag === "Failure") {
      expect(result.failure.message).toContain("before")
      expect(result.failure.message).toContain("after")
    }
  })
  it("a malformed document in a batch is reported at its element index on encode", () => {
    const result = Schema.encodeUnknownResult(batch)([{ id: "a", payload: "0" }, { id: "b", payload: "[" }])
    expect(result._tag).toBe("Failure")
    if (result._tag === "Failure") {
      expect(result.failure.message).toContain("[1]")
      expect(result.failure.message).toContain("payload")
    }
  })
  it("an optional field distinguishes an omitted payload from a canonical null", () => {
    const schema = Schema.Struct({ payload: Schema.optionalKey(Canonical) })
    const read = Schema.decodeUnknownSync(schema)
    expect(read({})).toEqual({})
    expect(read({ payload: null })).toEqual({ payload: "null" })
  })
  it("a record of documents retains its external identifiers and canonicalizes each value", () => {
    const records = Schema.Record(Schema.String, Canonical)
    const values = { "alpha/beta": { b: 1, a: 2 }, "0": false }
    expect(Schema.decodeUnknownSync(records)(values)).toEqual({ "alpha/beta": "{\"a\":2,\"b\":1}", "0": "false" })
  })
  it("each embedded document establishes a fresh root context for toJSON", () => {
    const key = { toJSON: (name: string) => name }
    const docs = Schema.decodeUnknownSync(batch)([{ id: "a", payload: key }, { id: "b", payload: [key] }])
    expect(docs.map(record => record.payload)).toEqual(["\"\"", "[\"0\"]"])
  })
  it("a fixed tuple keeps a JSON string field distinct from unquoted text", () => {
    const schema = Schema.Tuple([Schema.String, Canonical])
    const tuple = Schema.decodeUnknownSync(schema)(["false", "false"])
    expect(tuple).toEqual(["false", "\"false\""])
    expect(Schema.encodeUnknownSync(schema)(tuple)).toEqual(["false", "false"])
  })
  it("a JSON-string adapter canonicalizes only after parsing the wire document", () => {
    const wire = Schema.fromJsonString(Canonical)
    expect(Schema.decodeUnknownSync(wire)(" { \"z\":1.00, \"a\": -0 }")).toBe("{\"a\":0,\"z\":1}")
  })
  it("an outer JSON transport encodes the document contents without double quoting", () => {
    const wire = Schema.fromJsonString(envelope)
    const value = Schema.decodeUnknownSync(wire)("{\"id\":\"1\",\"payload\":{\"z\":2,\"a\":3}}")
    expect(Schema.encodeUnknownSync(wire)(value)).toBe("{\"id\":\"1\",\"payload\":{\"a\":3,\"z\":2}}")
  })
  it("an outer reviver can replace a wire value before canonical member ordering", () => {
    const wire = Schema.fromJsonString(Canonical, {
      reviver: (key, value) => key === "row" ? { z: value, a: true } : value
    })
    expect(Schema.decodeUnknownSync(wire)("{\"row\":1}")).toBe("{\"row\":{\"a\":true,\"z\":1}}")
  })
  it("outer excess-property checks do not strip arbitrary keys from a canonical payload", () => {
    const read = Schema.decodeUnknownSync(envelope, { onExcessProperty: "error" })
    expect(read({ id: "a", payload: { arbitrary: [1] } }).payload).toBe("{\"arbitrary\":[1]}")
    expect(() => read({ id: "a", payload: 1, extra: true })).toThrow()
  })
})

describe("document lifetime and Effect evaluation", () => {
  it("the decode effect reads the input at execution time", () => {
    const input = { a: 1 }
    const operation = Schema.decodeUnknownEffect(Canonical)(input)
    input.a = 2
    expect(Effect.runSync(operation)).toBe("{\"a\":2}")
  })
  it("repeated executions of the same effect observe fresh hook results", () => {
    let next = 0
    const operation = Schema.decodeUnknownEffect(Canonical)({ toJSON: () => ++next })
    expect(Effect.runSync(operation)).toBe("1")
    expect(Effect.runSync(operation)).toBe("2")
  })
  it("an encoded document is independent of subsequent input mutations", () => {
    const source = { items: [{ value: 1 }] }
    const text = decode(source)
    source.items[0]!.value = 2
    expect(parse(text)).toEqual({ items: [{ value: 1 }] })
  })
  it("two parses of one document return independent mutable object graphs", () => {
    const text = decode({ items: [1, 2] })
    const first = parse(text) as { items: Array<number> }
    first.items.pop()
    expect(parse(text)).toEqual({ items: [1, 2] })
  })
  it("parsing a document materializes shared input objects as independent siblings", () => {
    const shared = { value: true }
    const output = parse(decode([shared, shared])) as Array<unknown>
    expect(output[0]).toEqual(output[1])
    expect(output[0]).not.toBe(output[1])
  })
  it("asynchronous schema failures reject with the package's typed issue", async () => {
    await expect(
      Schema.decodeUnknownPromise(Canonical)({
        toJSON() {
          throw new Error("provider failed")
        }
      })
    ).rejects.toMatchObject({ _tag: "SchemaError" })
  })
  it("captures invalid document text without swallowing a valid JSON null", () => {
    const read = Schema.encodeUnknownOption(Canonical)
    expect(read("null")).toMatchObject({ _tag: "Some", value: null })
    expect(read("broken")).toMatchObject({ _tag: "None" })
  })
  it("a decoded value can re-enter the same schema from inside a hook", () => {
    const value = { toJSON: () => ({ inner: decode({ b: 2, a: 1 }) }) }
    expect(parse(decode(value))).toEqual({ inner: "{\"a\":1,\"b\":2}" })
  })
  it("an effect can recover from an invalid candidate with a canonical fallback", () => {
    const operation = Schema.decodeUnknownEffect(Canonical)(NaN).pipe(Effect.orElseSucceed(() => decode({ ok: false })))
    expect(Effect.runSync(operation)).toBe("{\"ok\":false}")
  })
  it("concurrent document effects keep failures local to the offending element", async () => {
    const jobs = [{ k: 1 }, Infinity, [2]].map(input => Effect.result(Schema.decodeUnknownEffect(Canonical)(input)))
    const result = await Effect.runPromise(Effect.all(jobs, { concurrency: "unbounded" }))
    expect(result.map(r => r._tag === "Success" ? r.success : r.failure._tag)).toEqual([
      "{\"k\":1}",
      "SchemaError",
      "[2]"
    ])
  })
  it("a required field whose value is undefined cannot silently disappear as a member", () => {
    const value = { id: "a", payload: undefined }
    expect(decode(value)).toBe("{\"id\":\"a\"}")
    expect(() => Schema.decodeUnknownSync(envelope)(value)).toThrow()
  })
})
