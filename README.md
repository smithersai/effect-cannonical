<!-- Deep reviewed and polished by a human. -->

# `@smthrs/canonical`

Two objects with the same entries in different key order — `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }` — serialize to the same string, so their digests and keys match.

This package exposes an inlined canonical JSON serializer as an Effect schema, following the [RFC 8785 JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785.html).

## Installation

The `@smthrs/canonical` releases on npm are published from the
[Smithers monorepo](https://github.com/smithersai/smithers), not from this
repository. To use this repository's version, build and pack a checkout:

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Then, in the consuming project, install the tarball with the matching Effect
version:

```sh
pnpm add /path/to/smthrs-canonical-0.1.0.tgz effect@4.2.1
```

Use `pnpm pack`, not `npm pack`: only pnpm rewrites the package entry points to
the built files. GitHub source archives contain no built files and cannot be
installed directly.

## Usage

```typescript
import { Canonical } from "@smthrs/canonical"
import { Schema } from "effect"

const document = Schema.decodeUnknownSync(Canonical)({ b: 2, a: 1 })
// '{"a":1,"b":2}'
```

## Development

```sh
pnpm install --frozen-lockfile
pnpm run verify
```

`verify` runs formatting and lint checks, TypeScript checks, the Vitest suite,
and the ESM/CJS build. Build output in `dist/` is not committed. npm publishing is
intentionally not part of this repository's CI.
