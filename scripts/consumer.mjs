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
