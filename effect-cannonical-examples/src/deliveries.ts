import { Effect } from "effect"
import { readFile } from "node:fs/promises"
import { basename } from "node:path"
import type { Delivery } from "./ledger.ts"

/** Reads one JSON Lines file, naming each delivery after the file and line it came from. */
export const readDeliveries = (file: string): Effect.Effect<ReadonlyArray<Delivery>, Error> =>
  Effect.tryPromise({
    try: () => readFile(file, "utf8"),
    catch: (cause) => new Error(`Cannot read ${file}`, { cause })
  }).pipe(
    Effect.map((content) =>
      content.split(/\r?\n/).flatMap((text, index) =>
        text.trim() === "" ? [] : [{ source: `${basename(file, ".jsonl")}:${index + 1}`, text }]
      )
    )
  )
