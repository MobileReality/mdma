## Tasks

| Step | What | Status | Commit |
|---|---|---|---|
| 1 | Read version from package.json, regression test, patch changeset | done | this commit |

## Decisions
- Same `createRequire(import.meta.url)('../package.json')` form as the CLI fix in PR #116; no shared helper.
- `src/index.ts` and `dist/index.js` are both one level below package.json. npm tarballs always contain package.json, and the 0.2.4 `.mcpb` has it at the bundle root beside `dist/`, so no fallback is needed.
- packages/mcp has no @types/node (the CLI gets it transitively) and adding dependencies is out of scope, so `src/node-module.d.ts` declares only `createRequire`.

## Non-goals
- packages/cli, server.json, manifest.json, version fields, release workflows, dependencies.
- Asserting the version in smoke-pack.mjs (prints it already).

## Validation
pnpm build, typecheck, lint, test, biome format on changed files, mcp smoke:pack
