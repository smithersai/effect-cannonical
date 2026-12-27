import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { describe, expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

const document = Schema.decodeUnknownSync(Canonical)
const parse = Schema.encodeUnknownSync(Canonical)
const normalize = (text: string) => document(parse(text))
const invalid = (text: unknown) => {
  const error = Effect.runSync(Effect.flip(Schema.encodeUnknownEffect(Canonical)(text)))
  expect(error._tag).toBe("SchemaError")
}

describe("JSON text and canonical documents", () => {
  it("decoding JSON-looking text quotes it instead of parsing it", () => {
    const text = "{\"z\":1,\"a\":2}"
    expect(document(text)).toBe("\"{\\\"z\\\":1,\\\"a\\\":2}\"")
    expect(normalize(text)).toBe("{\"a\":2,\"z\":1}")
  })
  it("removes insignificant JSON whitespace while retaining whitespace inside keys and values", () => {
    expect(normalize(" \r\n { \" x \" : \"  A  B  \", \"a\": [ 1 , 2 ] }\t")).toBe("{\" x \":\"  A  B  \",\"a\":[1,2]}")
  })
  it("distinguishes the text of a JSON scalar from the scalar itself", () => {
    expect(normalize("[\"null\",null,\"false\",false,\"0\",0]")).toBe("[\"null\",null,\"false\",false,\"0\",0]")
  })
  it("uses the last member when two source keys decode to the same property", () => {
    expect(normalize("{\"a\":1,\"b\":2,\"\\u0061\":3}")).toBe("{\"a\":3,\"b\":2}")
  })
  it("sorts names after unescaping their UTF-16 content", () => {
    expect(normalize("{\"Z\":2,\"\\u0041\":1,\"!\":3}")).toBe("{\"!\":3,\"A\":1,\"Z\":2}")
  })
  it("orders control characters before punctuation even when their escaped spelling sorts later", () => {
    expect(document({ "!": 1, "\r": 2, "\t": 3, " ": 4 })).toBe("{\"\\t\":3,\"\\r\":2,\" \":4,\"!\":1}")
  })
  it("places the shorter member before a longer name sharing its entire prefix", () => {
    expect(document({ "a ": 1, "a": 2, "a\u0000": 3, "": 4 })).toBe("{\"\":4,\"a\":2,\"a\\u0000\":3,\"a \":1}")
  })
  it("sorts at the second code unit of adjacent supplementary characters", () => {
    expect(document({ "😁": 2, "😀": 1, "😂": 3 })).toBe("{\"😀\":1,\"😁\":2,\"😂\":3}")
  })
  it("retains lexical order across the maximum array-index property boundary", () => {
    expect(document({ "4294967295": 1, "9": 2, "4294967294": 3, "01": 4 })).toBe(
      "{\"01\":4,\"4294967294\":3,\"4294967295\":1,\"9\":2}"
    )
  })
  it("renders a JSON escape for every C0 code using short forms only where defined", () => {
    const controls = String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i))
    expect(document(controls)).toBe(
      "\"\\u0000\\u0001\\u0002\\u0003\\u0004\\u0005\\u0006\\u0007\\b\\t\\n\\u000b\\f\\r\\u000e\\u000f\\u0010\\u0011\\u0012\\u0013\\u0014\\u0015\\u0016\\u0017\\u0018\\u0019\\u001a\\u001b\\u001c\\u001d\\u001e\\u001f\""
    )
  })
  it("does not introduce JavaScript-specific escapes for line and paragraph separators", () => {
    expect(document("a\u2028b\u2029c")).toBe("\"a\u2028b\u2029c\"")
  })
  it("distinguishes a literal backslash escape from an actual control character", () => {
    expect(normalize("[\"\\\\n\",\"\\u000a\"]")).toBe("[\"\\\\n\",\"\\n\"]")
  })
  it("removes optional slash escapes without disturbing a literal backslash", () => {
    expect(normalize("\"a\\/b\\\\c\"")).toBe("\"a/b\\\\c\"")
  })
  it("coalesces escaped high and low surrogate pairs into UTF-8 output", () => {
    expect(Array.from(new TextEncoder().encode(normalize("\"\\ud83d\\ude00\"")))).toEqual([34, 240, 159, 152, 128, 34])
  })
  it("does not merge surrogate halves across adjacent strings", () => {
    expect(() => normalize("[\"\\ud800\",\"\\udc00\"]")).toThrow("Lone surrogate")
  })
  it("accepts syntactically escaped lone surrogates on parse but rejects them on canonical output", () => {
    const value = parse("{\"x\":\"\\uD800\"}")
    expect(value).toEqual({ x: "\ud800" })
    expect(() => document(value)).toThrow("Lone surrogate")
  })
  it("preserves negative zero at the parse boundary and normalizes its output sign", () => {
    const value = parse("-0.000e+2")
    expect(Object.is(value, -0)).toBe(true)
    expect(document(value)).toBe("0")
  })
  it("normalizes equivalent exponent and fixed-point spellings to one shortest representation", () => {
    expect(normalize("[0.1200e2,12.000,120e-1,1.2E+01]")).toBe("[12,12,12,12]")
  })
  it("parses rounded binary64 integers while leaving decimal identifier strings lossless", () => {
    expect(normalize("[9007199254740993,\"9007199254740993\"]")).toBe("[9007199254740992,\"9007199254740993\"]")
  })
  it("rejects parsed numeric overflow rather than replacing it with null", () => {
    const value = parse("1e400")
    expect(value).toBe(Infinity)
    expect(() => document(value)).toThrow("Infinity is not allowed")
  })
  it("rejects non-string inputs to the document parser instead of coercing them", () => {
    for (const value of [null, 1, true, ["1"], { value: "1" }]) invalid(value)
  })
  it("requires one complete root document instead of accepting a valid prefix", () => {
    invalid("{\"x\":1}\n{\"y\":2}")
    invalid("true false")
  })
  it("requires literal control characters inside strings to be escaped", () => {
    invalid("\"first\nsecond\"")
    expect(parse("\"first\\nsecond\"")).toBe("first\nsecond")
  })
  it("requires JSON number syntax rather than JavaScript numeric literal extensions", () => {
    for (const text of ["+1", "01", ".5", "1.", "0x20", "1e", "NaN", "Infinity"]) invalid(text)
  })
  it("rejects trailing commas instead of turning missing members into placeholders", () => {
    invalid("[1,]")
    invalid("{\"x\":1,}")
  })
})
