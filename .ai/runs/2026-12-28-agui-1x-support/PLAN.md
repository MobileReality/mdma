# AG-UI 1.x support for mdma-agui

## Tasks
| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Widen peers, move dev deps and example to 1.x, flatten content-part tool results | done | dfd2696 |
| 2 | Real-agent test over `HttpAgent` with a stubbed `fetch` | done | f38be6b |
| 3 | Add the `status` that AG-UI requires on resume entries | done | f38be6b |
| 4 | Docs, install command, changeset | done | 9632bd9 |

## Validation
`pnpm build`; `pnpm typecheck`; `pnpm lint`; `pnpm test`; `pnpm biome format <changed files>`;
`pnpm install --frozen-lockfile`; packed tarball next to `@ag-ui/{client,core}@1.0.8` under `npm install --dry-run`;
typecheck and tests again with `@ag-ui/*` at 0.0.57.

## Decisions
- Non-text parts become `[image]`, `[document]` etc. Never the source: it can be base64 or a signed URL. Parts are joined by newlines.
- No runtime import of `contentToText`: it does not exist in 0.0.x, and the bridge has no runtime dependency on AG-UI.
- The test uses `HttpAgent` (an `AbstractAgent` subclass) so events also pass the client's wire parsing. A hand-written `run()` would need `rxjs` as a new dev dependency.
- Resume entries sent today fail `ResumeEntrySchema` (missing `status`) in 0.0.57 and 1.x. A server that validates its input rejects the resume, so it is fixed here. No exported type changes.

## Non-goals
Bridge refactor, `packages/mcp`, `packages/cli`, versioning or publishing.
