import { Console, Effect } from "effect"
import { readDeliveries } from "./deliveries.ts"
import { ingest, type Outcome, type Report, type Row } from "./ledger.ts"

const describe = (outcome: Outcome): string => {
  switch (outcome._tag) {
    case "accepted":
      return `key ${outcome.key.slice(0, 12)}`
    case "duplicate":
      return `of ${outcome.of}`
    case "conflict":
      return `with ${outcome.with}: ${outcome.changes.join(", ")}`
    case "quarantined":
      return outcome.reason
  }
}

const names = (rows: ReadonlyArray<Row>) => [...new Set(rows.map(({ id, source }) => id ?? source))].join(", ")

const render = ({ recovered, rows, unresolved }: Report): string => {
  const count = (tag: Outcome["_tag"]) => `${rows.filter((row) => row.outcome._tag === tag).length} ${tag}`
  const lines = [
    ...rows.map(({ id, outcome, source }) =>
      [source.padEnd(13), (id ?? "unknown").padEnd(9), outcome._tag.padEnd(12), describe(outcome)].join(" ")
    ),
    "",
    `${rows.length} deliveries: ${
      [count("accepted"), count("duplicate"), count("conflict"), count("quarantined")].join(", ")
    }`
  ]
  if (recovered.length > 0) lines.push("", `Recovered: ${names(recovered)}`)
  if (unresolved.length > 0) {
    lines.push(
      "",
      `Not ingested: ${names(unresolved)}`,
      "Ask the sender to correct the quarantined field and send the event again with the same id,",
      "then rerun with the corrected file added. For the sample data: pnpm run replay"
    )
  }
  return lines.join("\n")
}

const program = Effect.gen(function*() {
  const files = process.argv.slice(2)
  const deliveries = yield* Effect.forEach(files, readDeliveries)
  const report = yield* ingest(deliveries.flat())
  yield* Console.log(render(report))
  return report.unresolved.length === 0 ? 0 : 1
}).pipe(
  Effect.catch((error) => Console.error(error.message).pipe(Effect.as(2)))
)

process.exitCode = await Effect.runPromise(program)
