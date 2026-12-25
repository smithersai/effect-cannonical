import { Canonical } from "@smthrs/canonical"
import { Data, Effect, Option, Result, Schema } from "effect"
import { createHash } from "node:crypto"

export const ShipmentEvent = Schema.Struct({
  id: Schema.String,
  type: Schema.Literals(["parcel.scanned", "parcel.weighed", "parcel.delivered"]),
  occurredAt: Schema.DateTimeUtcFromString,
  parcel: Schema.Struct({
    tracking: Schema.String,
    pieces: Schema.Int,
    weightKg: Schema.Finite
  }),
  recipient: Schema.String,
  note: Schema.String
})

const EventText = Schema.fromJsonString(ShipmentEvent)
const EventId = Schema.fromJsonString(Schema.Struct({ id: Schema.String }))

export interface KeyedEvent {
  readonly id: string
  readonly document: Canonical
  readonly key: string
}

/** The event has no trustworthy key. `id` is missing when the text did not contain a readable one. */
export class Unkeyable extends Data.TaggedError("Unkeyable")<{
  readonly id: string | undefined
  readonly reason: string
}> {}

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/**
 * Path to the value `Canonical` refused. Its error names the problem but not
 * the field, so this follows the child that is refused on its own.
 */
const locate = (value: unknown): string => {
  if (typeof value !== "object" || value === null) return ""
  for (const [name, child] of Object.entries(value)) {
    if (Result.isFailure(Schema.decodeUnknownResult(Canonical)(child))) {
      return `[${JSON.stringify(name)}]${locate(child)}`
    }
  }
  return ""
}

/**
 * Turns the text of one delivery into a content key.
 *
 * Decoding and re-encoding through `ShipmentEvent` settles what the values
 * mean, such as which instant a timestamp names. `Canonical` then settles how
 * they are written, so equal events hash to equal keys.
 */
export const keyEvent = Effect.fn("keyEvent")(function*(text: string) {
  const id = Option.getOrUndefined(Schema.decodeUnknownOption(EventId)(text))?.id
  const refuse = (reason: string) => new Unkeyable({ id, reason: reason.replaceAll(/\s+/g, " ") })

  const event = yield* Schema.decodeUnknownEffect(EventText)(text).pipe(
    Effect.flatMap(Schema.encodeEffect(ShipmentEvent)),
    Effect.mapError((error) => refuse(error.message))
  )
  const document = yield* Schema.decodeUnknownEffect(Canonical)(event).pipe(
    Effect.mapError((error) => refuse(`${error.message} at ${locate(event)}`))
  )
  return { id: event.id, document, key: sha256(document) } satisfies KeyedEvent
})
