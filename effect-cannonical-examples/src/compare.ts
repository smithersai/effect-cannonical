import { Canonical } from "@smthrs/canonical"
import { Console, Effect, Schema } from "effect"
import { readDeliveries } from "./deliveries.ts"
import { keyEvent, sha256 } from "./shipment.ts"

const canonicalize = Schema.decodeUnknownEffect(Canonical)

const strategies = {
  "raw text": (text: string) => Effect.succeed(sha256(text)),
  "JSON.stringify": (text: string) => Effect.succeed(sha256(JSON.stringify(JSON.parse(text)))),
  "Canonical": (text: string) => Effect.map(canonicalize(JSON.parse(text)), sha256),
  "schema + Canonical": (text: string) => Effect.map(keyEvent(text), ({ key }) => key)
}

/** What the US gateway did differently to each event, by line. */
const differences = [
  "same event: 1.250E1 for 12.5, \\u00e9 for é",
  "same event: members in another order",
  "same event: +01:00 offset for Z",
  "changed event: 8.2 kg, not 3.2 kg"
]

const program = Effect.gen(function*() {
  const eu = yield* readDeliveries("data/gateway-eu.jsonl")
  const us = yield* readDeliveries("data/gateway-us.jsonl")

  yield* Console.log("Do the EU and US copies get the same key?\n")
  yield* Console.log(["".padEnd(43), ...Object.keys(strategies)].join("  "))
  for (const [index, difference] of differences.entries()) {
    const cells = [difference.padEnd(43)]
    for (const [name, key] of Object.entries(strategies)) {
      const same = (yield* key(eu[index]!.text)) === (yield* key(us[index]!.text))
      cells.push((same ? "yes" : "no").padEnd(name.length))
    }
    yield* Console.log(cells.join("  ").trimEnd())
  }
})

await Effect.runPromise(program)
