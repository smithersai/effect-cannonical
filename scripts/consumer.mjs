import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import * as esmSchema from "effect/Schema"
import { Canonical as esm } from "../dist/esm/index.js"

const require = createRequire(import.meta.url)
const cjs = require("../dist/cjs/index.js").Canonical
const key = { toJSON: (name) => name }

for (const [format, schema, Schema] of [["ESM", esm, esmSchema], ["CommonJS", cjs, require("effect/Schema")]]) {
  const decode = Schema.decodeUnknownSync(schema)
  const encode = Schema.encodeUnknownSync(schema)
  const roundTrip = (value) => encode(decode(value))
  const check = (name, run) => test(format + " / " + name, run)

  check("sorts values created by a hook", () => {
    assert.equal(decode({ toJSON: () => ({ z: 1, a: 2 }) }), '{"a":2,"z":1}')
  })
  check("passes the root key to a hook", () => assert.equal(roundTrip(key), ""))
  check("resolves a shared hook independently at each property", () => {
    assert.deepEqual(roundTrip({ z: key, a: key }), { a: "a", z: "z" })
  })
  check("passes double-digit indices inside nested lists", () => {
    assert.equal(roundTrip({ list: Array(11).fill(key) }).list[10], "10")
  })
  check("rejects a missing slot after a valid document", () => {
    assert.deepEqual(roundTrip([]), [])
    assert.throws(() => decode(new Array(1)), /Sparse array/)
  })
  check("keeps explicit undefined positions", () => {
    assert.deepEqual(roundTrip([undefined, true, undefined]), [null, true, null])
  })
  check("omits undefined hook members before sorting the remaining document", () => {
    assert.equal(decode({ z: true, a: { toJSON: () => undefined }, b: 2 }), '{"b":2,"z":true}')
  })
  check("keeps array positions for missing hook results", () => {
    assert.deepEqual(roundTrip([{ toJSON: () => undefined }, "next"]), [null, "next"])
  })
  check("omits functions without emitting empty list entries", () => {
    assert.deepEqual(roundTrip([1, () => false, 3]), [1, 3])
  })
  check("recovers after a hook raises an error", () => {
    assert.throws(() => decode({ toJSON() { throw new Error("hook error") } }), /hook error/)
    assert.deepEqual(roundTrip({ a: 1 }), { a: 1 })
  })
}

// Exchange documents between the built entry points and their matching Effect runtimes.
const commonSchema = require("effect/Schema")
const writeEsm = esmSchema.decodeUnknownSync(esm)
const writeCjs = commonSchema.decodeUnknownSync(cjs)
const readEsm = esmSchema.encodeUnknownSync(esm)
const readCjs = commonSchema.encodeUnknownSync(cjs)

test("an ESM document travels as UTF-8 bytes to a CommonJS reader", () => {
  const value = { "文": "résumé", message: "🌿\n" }
  const bytes = new TextEncoder().encode(writeEsm(value))
  const wire = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  assert.deepEqual(readCjs(wire), value)
  assert.equal(writeCjs(readCjs(wire)), wire)
})

test("CommonJS and ESM producers agree on nested integer-like keys", () => {
  const first = writeCjs({ rows: [{ 2: true, 10: false }], count: 1 })
  const second = writeEsm({ count: 1, rows: [{ 10: false, 2: true }] })
  assert.equal(first, '{"count":1,"rows":[{"10":false,"2":true}]}')
  assert.equal(first, second)
})

test("ESM can read a newline-delimited stream emitted from CommonJS", () => {
  const rows = [{ message: "line 1\nline 2" }, "next", null, [1, 2]]
  const wire = rows.map(row => writeCjs(row)).join("\n")
  assert.deepEqual(wire.split("\n").map(line => readEsm(line)), rows)
})

test("ESM and CommonJS subpath exports expose the same schema as their barrel", async () => {
  const direct = await import("../dist/esm/Canonical.js")
  assert.equal(direct.Canonical, esm)
  assert.equal(require("../dist/cjs/Canonical.js").Canonical, cjs)
})

test("an application can send a document field through an outer JSON envelope", () => {
  const payload = { b: ["text", null], a: 1 }
  const sent = JSON.stringify({ revision: 3, body: writeCjs(payload) })
  const envelope = esmSchema.Struct({ revision: esmSchema.Number, body: esm })
  const received = esmSchema.encodeUnknownSync(envelope)(JSON.parse(sent))
  assert.deepEqual(received, { revision: 3, body: payload })
})

test("CommonJS can recover only the failing record of an ESM batch", () => {
  const batch = [writeEsm({ first: true }), "unfinished", writeEsm([1, 2])]
  const parse = commonSchema.encodeUnknownResult(cjs)
  const values = batch.map(text => {
    const outcome = parse(text)
    return outcome._tag === "Success" ? outcome.success : outcome.failure._tag
  })
  assert.deepEqual(values, [{ first: true }, "SchemaError", [1, 2]])
})

test("a CommonJS reader edits and reserializes an ESM document without mutating the source", () => {
  const source = { z: { value: 1 } }
  const original = writeEsm(source)
  const draft = readCjs(original)
  draft.z.value++
  draft.a = true
  assert.equal(writeCjs(draft), '{"a":true,"z":{"value":2}}')
  assert.deepEqual(readEsm(original), { z: { value: 1 } })
})

test("a wire JSON decoder in ESM normalizes incoming text for CommonJS consumption", () => {
  const receive = esmSchema.decodeUnknownSync(esmSchema.fromJsonString(esm))
  const canonical = receive(' { "z": -0.0, "a": 12e-1 } ')
  assert.equal(canonical, '{"a":1.2,"z":0}')
  assert.deepEqual(readCjs(canonical), { a: 1.2, z: 0 })
})

test("a CommonJS producer can return a Promise document to an asynchronous ESM consumer", async () => {
  const text = await commonSchema.decodeUnknownPromise(cjs)({ when: new Date(0), count: 1 })
  const value = await esmSchema.encodeUnknownPromise(esm)(text)
  assert.deepEqual(value, { count: 1, when: "1970-01-01T00:00:00.000Z" })
})

test("a shared payload sent across formats has independent copies after parsing", () => {
  const row = { values: [1] }
  const list = readEsm(writeCjs([row, row]))
  list[0].values.push(2)
  assert.deepEqual(list[1].values, [1])
  assert.equal(writeEsm(list), '[{"values":[1,2]},{"values":[1]}]')
})
