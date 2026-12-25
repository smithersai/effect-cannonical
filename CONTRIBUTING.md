# Contributing

Use Node.js 22.19 or newer and the pnpm version pinned by `packageManager` in
`package.json`.

```sh
pnpm install --frozen-lockfile
pnpm run verify
```

Changes should include tests for behavior and keep the RFC 8785 compatibility
contract documented in the README.
