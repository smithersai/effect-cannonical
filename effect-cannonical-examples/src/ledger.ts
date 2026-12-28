import { Canonical } from "@smthrs/canonical"
import { Effect, Result, Schema } from "effect"
import { type KeyedEvent, keyEvent } from "./shipment.ts"

export interface Delivery {
  /** Where the text came from, for example `gateway-eu:3`. */
  readonly source: string
  readonly text: string
}

export type Outcome =
  | { readonly _tag: "accepted"; readonly key: string }
  | { readonly _tag: "duplicate"; readonly of: string }
  | { readonly _tag: "conflict"; readonly with: string; readonly changes: ReadonlyArray<string> }
  | { readonly _tag: "quarantined"; readonly reason: string }

export interface Row {
  readonly source: string
  readonly id: string | undefined
  readonly outcome: Outcome
}

export interface Report {
  readonly rows: ReadonlyArray<Row>
  /** Quarantined deliveries whose event also arrived intact. */
  readonly recovered: ReadonlyArray<Row>
  /** Quarantined deliveries whose event never did. */
  readonly unresolved: ReadonlyArray<Row>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const diff = (before: unknown, after: unknown, path: string): ReadonlyArray<string> => {
  if (isRecord(before) && isRecord(after)) {
    const names = new Set([...Object.keys(before), ...Object.keys(after)])
    return [...names].flatMap((name) => diff(before[name], after[name], `${path}[${JSON.stringify(name)}]`))
  }
  const [from, to] = [JSON.stringify(before), JSON.stringify(after)]
  return from === to ? [] : [`${path} ${from} -> ${to}`]
}

/** Encoding a `Canonical` document parses it back, so the stored documents are enough to explain a conflict. */
const parse = Schema.encodeSync(Canonical)

const settle = (event: KeyedEvent, first: (KeyedEvent & { readonly source: string }) | undefined): Outcome => {
  if (first === undefined) return { _tag: "accepted", key: event.key }
  if (first.key === event.key) return { _tag: "duplicate", of: first.source }
  return { _tag: "conflict", with: first.source, changes: diff(parse(first.document), parse(event.document), "") }
}

/**
 * Applies deliveries in order. The first intact copy of an event id is kept, a
 * later copy with the same key is a duplicate, and one with another key is a
 * conflict. A quarantined delivery is never recorded, so its id stays free.
 */
export const ingest = Effect.fn("ingest")(function*(deliveries: ReadonlyArray<Delivery>) {
  const ledger = new Map<string, KeyedEvent & { readonly source: string }>()
  const rows: Array<Row> = []

  for (const { source, text } of deliveries) {
    const keyed = yield* Effect.result(keyEvent(text))
    if (Result.isFailure(keyed)) {
      const { id, reason } = keyed.failure
      rows.push({ source, id, outcome: { _tag: "quarantined", reason } })
      continue
    }
    const event = keyed.success
    const outcome = settle(event, ledger.get(event.id))
    if (outcome._tag === "accepted") ledger.set(event.id, { ...event, source })
    rows.push({ source, id: event.id, outcome })
  }

  const quarantined = rows.filter(({ outcome }) => outcome._tag === "quarantined")
  const arrived = ({ id }: Row) => id !== undefined && ledger.has(id)
  return {
    rows,
    recovered: quarantined.filter(arrived),
    unresolved: quarantined.filter((row) => !arrived(row))
  } satisfies Report
})
