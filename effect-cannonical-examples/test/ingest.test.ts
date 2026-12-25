import { Canonical } from "@smthrs/canonical"
import { Effect, Schema } from "effect"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { ingest } from "../src/ledger.ts"
import { keyEvent } from "../src/shipment.ts"

const lines = (file: string) =>
  readFileSync(new URL(`../data/${file}.jsonl`, import.meta.url), "utf8")
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ source: `${file}:${index + 1}`, text }))

const eu = lines("gateway-eu")
const us = lines("gateway-us")
const redelivery = lines("redelivery")

const run = (...batches: ReadonlyArray<typeof eu>) => Effect.runSync(ingest(batches.flat()))
const outcomes = (report: ReturnType<typeof run>) => report.rows.map(({ id, outcome }) => `${id} ${outcome._tag}`)

/** A valid event with some members replaced, as JSON text. */
const variant = (changes: object) => JSON.stringify({ ...JSON.parse(eu[0]!.text), ...changes })
const refusal = (text: string) => Effect.runSync(Effect.flip(keyEvent(text)))

test("the key covers the canonical document, not the text that arrived", () => {
  const { document, key } = Effect.runSync(keyEvent(us[0]!.text))
  assert.equal(
    document,
    "{\"id\":\"evt_1001\",\"note\":\"\",\"occurredAt\":\"2026-03-04T09:15:00.000Z\","
      + "\"parcel\":{\"pieces\":1,\"tracking\":\"SYN-7Q4K-0001\",\"weightKg\":12.5},"
      + "\"recipient\":\"Zoé Martin\",\"type\":\"parcel.scanned\"}"
  )
  assert.equal(key, "f0b66c70159b279d2a4e53e91918b46339fb51daa494ce07b952055723456281")
})

test("whichever gateway arrives first, accepted events get the same keys", () => {
  const keys = (report: ReturnType<typeof run>) =>
    report.rows.flatMap(({ id, outcome }) =>
      outcome._tag === "accepted" && id !== "evt_1004" ? [[id, outcome.key]] : []
    )
  assert.equal(keys(run(eu, us)).length, 3)
  assert.deepEqual(keys(run(us, eu)), keys(run(eu, us)))
})

test("a changed event is a conflict that names the change and leaves the first copy in place", () => {
  const [first, changed, again] = run(eu, us, eu).rows.filter(({ id }) => id === "evt_1004")
  assert.equal(first!.outcome._tag, "accepted")
  assert.deepEqual(changed!.outcome, {
    _tag: "conflict",
    with: "gateway-eu:4",
    changes: ["[\"parcel\"][\"weightKg\"] 3.2 -> 8.2"]
  })
  assert.deepEqual(again!.outcome, { _tag: "duplicate", of: "gateway-eu:4" })
})

test("a note cut through an emoji is refused, and the corrected redelivery is accepted", () => {
  const sent = "Ring twice, the dog is friendly really 🐕 thanks"
  assert.equal(JSON.parse(eu[4]!.text).note, sent.slice(0, 40))
  assert.equal(JSON.parse(redelivery[0]!.text).note, Array.from(sent).slice(0, 40).join(""))

  const first = run(eu, us)
  assert.deepEqual(first.unresolved.map(({ id, source }) => [id, source]), [
    ["evt_1005", "gateway-eu:5"],
    ["evt_1005", "gateway-us:5"]
  ])
  assert.equal(refusal(eu[4]!.text).reason, "Lone surrogate is not allowed at [\"note\"]")

  const second = run(eu, us, redelivery)
  assert.equal(outcomes(second).at(-1), "evt_1005 accepted")
  assert.deepEqual(second.unresolved, [])
})

test("patching the note locally makes the corrected redelivery a conflict", () => {
  const event = JSON.parse(eu[4]!.text)
  const patched = JSON.stringify({ ...event, note: event.note.toWellFormed() })
  assert.deepEqual(outcomes(run([{ source: "patched:1", text: patched }], redelivery)), [
    "evt_1005 accepted",
    "evt_1005 conflict"
  ])
})

test("text that never decodes is quarantined with its reason", () => {
  assert.deepEqual({ ...refusal("{\"id\":\"evt_9\"") }, {
    _tag: "Unkeyable",
    id: undefined,
    reason: "Expected a valid JSON string"
  })

  // 2^53 + 1 parses to 2^53, so without Schema.Int two different counts would share a key.
  const rounded = variant({}).replace("\"pieces\":1", "\"pieces\":9007199254740993")
  assert.equal(refusal(rounded).id, "evt_1001")
  assert.equal(refusal(rounded).reason, "Expected an integer at [\"parcel\"][\"pieces\"]")
})

test("members outside the schema do not reach the key", () => {
  const key = (text: string) => Effect.runSync(keyEvent(text)).key
  assert.equal(key(variant({ receivedBy: "eu-west-3" })), key(eu[0]!.text))
})

test("Canonical alone loses the entries of a Map, a JSON codec keeps them", () => {
  const canonicalize = Schema.decodeUnknownSync(Canonical)
  const one = { scans: new Map([["hub", 1]]) }
  const two = { scans: new Map([["hub", 2]]) }
  assert.equal(canonicalize(one), canonicalize(two))

  const Scans = Schema.toCodecJson(Schema.Struct({ scans: Schema.ReadonlyMap(Schema.String, Schema.Int) }))
  const encode = Schema.encodeSync(Scans)
  assert.notEqual(canonicalize(encode(one)), canonicalize(encode(two)))
})
