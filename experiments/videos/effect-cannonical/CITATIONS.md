# Sources

All were read on 25 December 2026 (UTC).

## Project

- Source, README, package manifest and history: <https://github.com/smithersai/effect-cannonical>, commit
  `e2e968ac14e1ce4bd67e1a6ffb7b221f308c86d7`. MIT licence.
- Extraction from the monorepo: commit `1261da2`, 25 August 2026.
- Code shown on screen: `src/Canonical.ts` and `src/internal/canonicalize.ts`.

## npm registry

- Releases, dates, tags and source repository: <https://registry.npmjs.org/@smthrs%2Fcanonical>
- Downloads and dependents: <https://registry.npmjs.org/-/v1/search?text=canonicalize%20rfc8785&size=40> and
  <https://registry.npmjs.org/-/v1/search?text=@smthrs/canonical&size=60>
- Peers and their README files: <https://registry.npmjs.org/canonicalize>,
  <https://registry.npmjs.org/json-canonicalize>, <https://registry.npmjs.org/@truestamp%2Fcanonify>
- Newer schema code, compared but not copied: <https://registry.npmjs.org/@smthrs/canonical/-/canonical-1.0.0-rc.29.tgz>
- How siblings use it: `src/deriveKey.ts` in `@smthrs/keys` 1.0.0-rc.29, and `src/internal/CacheAdmission.ts` in
  `@smthrs/step-cache` 1.0.0-rc.29

## Test vectors

- <https://github.com/cyberphone/json-canonicalization>, folder `testdata`. Downloaded for the run and not stored here.

## Not available

- npm's download history API, GitHub's API and the RFC Editor site could not be reached. The videos therefore show no growth
  curve, stars or issue counts. What they say about RFC 8785 rests on the project's source comments and the test vectors.
- npm does not publish unique users, and nothing counts installs made from this repository.
- The registry counts 19 dependents. Reading 52 `@smthrs` manifests found 18 of them.
