<!-- Deep reviewed and polished by a human. -->

# `@smthrs/canonical`

Two objects with the same entries in different key order — `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }` — serialize to the same string, so their digests and keys match.

This package implements canonical JSON serialization in Effect, following the [RFC 8785 JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785.html).

It is developed and released independently from Smithers Flows. Install it
directly with `pnpm add @smthrs/canonical effect@4.2.1`.

```typescript
import { Canonical } from "@smthrs/canonical"
import { Schema } from "effect"

const document = Schema.decodeUnknownSync(Canonical)({ b: 2, a: 1 })
// '{"a":1,"b":2}'
```

The schema rejects sparse arrays. An explicit `undefined` in an array serializes as `null`.
A `toJSON` method receives the property name, array index as a string, or an empty string at the root.
When it returns `undefined`, the containing object omits the property and an array retains a `null` slot.
Direct function values are omitted from arrays and rejected in objects.
The schema sorts and validates hook results, including those from a root function or a bigint with a custom hook.
Encoding malformed document text reports a schema error.

## Boxed primitives

Use primitive numbers, booleans and strings for cache keys. Unlike `JSON.stringify`,
`Canonical` treats boxed primitives without a `toJSON` hook as ordinary objects and
serializes their own enumerable string keys. By default, `new Number(1)` and
`new Boolean(false)` both produce `{}`, while `new String("ab")` produces
`{"0":"a","1":"b"}`.

If a library gives you a boxed number, call `valueOf()` before serializing it
so different counts keep distinct keys.

```typescript
const serialize = Schema.decodeUnknownSync(Canonical)
const count = new Number(3)
serialize({ count }) // '{"count":{}}'
serialize({ count: count.valueOf() }) // '{"count":3}'
```

## Development

```sh
pnpm install --frozen-lockfile
pnpm run verify
```

`verify` runs formatting, lint, type and import-cycle checks, the Vitest suite,
the ESM and CommonJS builds and consumer tests against both builds.
Run `pnpm run build` before packing a source checkout. Generated files are excluded
from version control. The CI workflow does not publish to npm.

## Tested behavior

The circular dependency check exits with status 1 and reports `No TypeScript modules` when the source tree is empty. An empty tree cannot establish that a package is free of cycles.

The [document text tests](test/DocumentText.test.ts) check that a string containing JSON stays a quoted string when decoded as text. The [hook tests](test/Hooks.test.ts) check that a hook is read once, runs with the original receiver and produces sorted members.

Run the linked tests from the repository root after installing dependencies.

```sh
./node_modules/.bin/vitest run --maxWorkers=1 test/Canonical.test.ts test/Context.test.ts test/DocumentText.test.ts test/Hooks.test.ts test/ReplacementValues.test.ts test/SchemaComposition.test.ts test/Traversal.test.ts test/circular.test.ts
```

If you change a linked test, update this page in the same change. [How Smithers checks the links](https://github.com/smithersai/action/blob/2c1ef951d3fdb397325333f7c3a26429e5a315af/docs/impact.md)
