# effect-cannonical-examples

A runnable example for [`@smthrs/canonical`](https://github.com/smithersai/effect-cannonical): recognising the same
webhook when it arrives twice.

A carrier sends each shipment event through two gateways. Both copies describe the same event, but each gateway writes
the JSON its own way, so hashing the text does not reveal the duplicate. The example gives every event a key that
depends only on its content, then uses the key to accept, skip or flag each delivery.

## Setup

You need Node.js 22.19 or newer and pnpm. The example starts no services and writes no files.

```sh
pnpm install --frozen-lockfile
pnpm run check
```

`check` runs the type checker, the tests, and a smoke test that compares each command below with its file in
`expected/`.

## 1. See why the text is not enough

```sh
pnpm run compare
```

```text
Do the EU and US copies get the same key?

                                             raw text  JSON.stringify  Canonical  schema + Canonical
same event: 1.250E1 for 12.5, \u00e9 for é   no        yes             yes        yes
same event: members in another order         no        no              yes        yes
same event: +01:00 offset for Z              no        no              no         yes
changed event: 8.2 kg, not 3.2 kg            no        no              no         no
```

Each column is a SHA-256 of something different. `Canonical` settles how JSON is written: member order, number format
and escapes. It cannot know that `11:02+01:00` and `10:02Z` are the same instant, so the last column first decodes the
text with an Effect schema and encodes it again. The last row is a real change and must stay `no`.

## 2. Ingest both gateways

```sh
pnpm run ingest
```

```text
gateway-eu:1  evt_1001  accepted     key f0b66c70159b
gateway-eu:2  evt_1002  accepted     key 30b4177f0deb
gateway-eu:3  evt_1003  accepted     key 0a48576b2b06
gateway-eu:4  evt_1004  accepted     key 4f6fec866695
gateway-eu:5  evt_1005  quarantined  Lone surrogate is not allowed at ["note"]
gateway-us:1  evt_1001  duplicate    of gateway-eu:1
gateway-us:2  evt_1002  duplicate    of gateway-eu:2
gateway-us:3  evt_1003  duplicate    of gateway-eu:3
gateway-us:4  evt_1004  conflict     with gateway-eu:4: ["parcel"]["weightKg"] 3.2 -> 8.2
gateway-us:5  evt_1005  quarantined  Lone surrogate is not allowed at ["note"]

10 deliveries: 4 accepted, 3 duplicate, 1 conflict, 2 quarantined

Not ingested: evt_1005
Ask the sender to correct the quarantined field and send the event again with the same id,
then rerun with the corrected file added. For the sample data: pnpm run replay
```

This command exits with status 1, because one event could not be given a key.

- **duplicate**: the key matches the first copy, so there is nothing to do.
- **conflict**: the id is known but the content changed. The first copy is kept, and the row shows what differs.
  Conflicts do not change the exit status.
- **quarantined**: the text did not match the schema, or `Canonical` refused it. Nothing is recorded for the event.

## 3. Recover the quarantined event

The carrier limits notes to 40 characters, and its cut landed in the middle of an emoji. Half an emoji has no UTF-8
encoding, so there are no bytes to hash. `Canonical` fails instead of letting each host substitute its own. The fix
belongs in the sender, which should count whole characters:

```diff
-note.slice(0, 40)
+Array.from(note).slice(0, 40).join("")
```

`data/redelivery.jsonl` holds the corrected event under its original id. Add it to the run:

```sh
pnpm run replay
```

The command now exits with status 0. Its first ten rows are the same as before, and it ends with:

```text
redelivery:1  evt_1005  accepted     key 25f979d4a5a2

11 deliveries: 5 accepted, 3 duplicate, 1 conflict, 2 quarantined

Recovered: evt_1005
```

Do not repair the note yourself with `toWellFormed()`. That records a key for content the carrier never sent, and the
corrected event then arrives as a conflict.

## Use it in your own service

Start from `keyEvent` in `src/shipment.ts` and replace `ShipmentEvent` with your schema.

- **Keep the schema in front of `Canonical`.** On its own, `Canonical` turns every `Map` and `Set` into `{}`, so
  different values get the same key. If your schema has such fields, wrap it in `Schema.toCodecJson`.
- **Members outside the schema do not count.** If the sender adds a field you have not declared, a copy that differs
  only in that field is a duplicate.
- **Send 64-bit integers as strings.** `JSON.parse` rounds integers above 2^53. `Schema.Int` refuses them, so two
  different numbers cannot end up with one key.
- **Schema changes can change keys.** Store a schema version next to any key that outlives a deployment.
- **Replace the in-memory ledger.** Store the id, key and document in a table with a unique id, in the same transaction
  as the work the event triggers.

## Dependency pins

`@smthrs/canonical` is pinned to commit `e2e968a` of its repository, which is version 0.1.0. That version is not on npm.
The 1.0.0 release candidates there are built from another repository, `smithersai/smithers`. With `1.0.0-rc.29` the sample
events get the same keys, but refusals are worded differently and a `Map` is refused instead of emptied.

At this commit the package exports TypeScript source, which Node.js does not run from `node_modules`
(`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`). The scripts use `tsx` for that reason.

To move to a newer commit, change the SHA in `package.json`, then run `pnpm install` and `pnpm run check`.
