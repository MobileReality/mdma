# Contributing to MDMA

## Prerequisites

- **Node.js** 22.22+
- **pnpm** 10+ (`corepack enable`)
- **Git**

## Quick Start

```bash
git clone https://github.com/<your-user>/mdma.git
cd mdma
pnpm install
pnpm build
pnpm test
```

## Repository Structure

```
mr-mdma/
  packages/
    spec/                 # Zod schemas, TypeScript types
    parser/               # remark plugin: Markdown → MDMA AST
    runtime/              # State management, event bus, policy engine
    attachables-core/     # Component handlers (form, button, tasklist, …)
    renderer-react/       # React renderer
    prompt-pack/          # AI authoring prompts
    validator/            # MDMA document validation
  evals/                  # LLM evaluation suite (promptfoo)
  demo/                   # Demo application
  blueprints/             # Domain-specific MDMA documents
```

Managed with **pnpm workspaces** + **Turborepo**.

## Development Workflow

```bash
# Create a branch
git checkout -b feat/my-feature

# Build a single package
pnpm --filter @mobile-reality/mdma-runtime build

# Run tests for a single package
pnpm --filter @mobile-reality/mdma-runtime test

# Lint / typecheck / format
pnpm lint
pnpm typecheck
pnpm format
```

## Running Evals

LLM evaluation suite using [promptfoo](https://www.promptfoo.dev/):

```bash
# Base eval suite (25 tests)
pnpm eval

# Custom system prompt tests (10 tests)
pnpm eval:custom

# Multi-turn conversation tests (25 turns across 11 conversations)
pnpm eval:conversation

# All suites
pnpm eval:all

# View results in browser
pnpm eval:view
```

### Switching the model under test

Every config defaults to `openai:gpt-4.1-mini` (`openai:gpt-4.1` for the fixer-flow / prompt-builder suites). Override the provider for a single run via `EVAL_PROVIDER`:

```bash
# OpenAI models — uses OPENAI_API_KEY
EVAL_PROVIDER=openai:gpt-4o pnpm eval

# Anthropic / Google / Meta via OpenRouter — uses OPENROUTER_API_KEY
EVAL_PROVIDER=openrouter:anthropic/claude-sonnet-4 pnpm eval
EVAL_PROVIDER=openrouter:google/gemini-2.5-pro pnpm eval
EVAL_PROVIDER=openrouter:meta-llama/llama-3.3-70b-instruct pnpm eval
```

Add `OPENROUTER_API_KEY=...` to `evals/.env` alongside `OPENAI_API_KEY` to enable the OpenRouter route. You can also pin a default provider in `evals/.env` (e.g. `EVAL_PROVIDER=openrouter:anthropic/claude-sonnet-4`); inline `EVAL_PROVIDER=... pnpm eval` still overrides it for one-off runs.

### Models behind another OpenAI-compatible endpoint

For a model that OpenRouter does not carry, point the `openai:` provider at the endpoint and use the model's Hugging Face id. The variant selector reads the vendor segment of the id, so `speakleash/...` picks the `speakleash/bielik` prompt. This is how the Bielik rows in the prompt matrix were measured, through PLGrid's LLM Lab:

```bash
OPENAI_BASE_URL=https://llmlab.plgrid.pl/api/v1 \
OPENAI_API_KEY=<your PLGrid LLM Lab key> \
EVAL_PROVIDER=openai:chat:speakleash/Bielik-11B-v3.2-Instruct \
pnpm eval:author
```

`eval:author` runs the four suites behind the `MDMA_AUTHOR` matrix columns: one-shot (`pnpm eval`), one-shot custom (`eval:custom`), conversation (`eval:conversation`) and specific flow (`eval:flows`). Set these variables only for the run: `OPENAI_BASE_URL` sends every `openai:` provider to that endpoint.

## Adding a New Component Type

### 1. Define the schema in `@mobile-reality/mdma-spec`

Create `packages/spec/src/schemas/components/<name>.ts`:

```typescript
import { z } from 'zod';
import { ComponentBaseSchema } from '../component-base.js';

export const RatingComponentSchema = ComponentBaseSchema.extend({
  type: z.literal('rating'),
  maxStars: z.number().int().positive().default(5),
  onRate: z.string().optional(),
});
```

Register it in `packages/spec/src/schemas/components/index.ts` (discriminated union, `COMPONENT_TYPES`, `componentSchemaRegistry`).

### 2. Create the handler in `@mobile-reality/mdma-attachables-core`

Create `packages/attachables-core/src/<name>/<name>-handler.ts` and register it in `src/_shared/register-all.ts`.

### 3. Add a React renderer (optional)

Add a component in `packages/renderer-react/` if the component has UI.

### 4. Write tests

Add tests alongside your handler and schema. Run `pnpm test` to verify.

## Creating a Blueprint

Blueprints live in `blueprints/<name>/` and contain:

| File | Purpose |
|------|---------|
| `package.json` | Workspace metadata |
| `manifest.yaml` | Blueprint metadata (name, version, maturity, domain) |
| `document.md` | The MDMA document |
| `demo-data/` | Sample JSON fixtures |

Use an existing blueprint as reference.

## Commit Conventions

[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <description>
```

**Types:** `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`

**Scopes:** package names without `@mobile-reality/mdma-` prefix — `spec`, `parser`, `runtime`, `attachables-core`, `renderer-react`, `prompt-pack`, `validator`, `evals`

## Changesets

```bash
pnpm changeset
```

## Code Style

- **Biome** for formatting (`pnpm format`) and linting (`pnpm lint`), configured in `biome.json`
- **TypeScript** strict mode, ESM-only
- Prefix unused parameters with `_`

## Code of Conduct

[Contributor Covenant v2.1](https://www.contributor-covenant.org/version/2/1/code_of_conduct/). Be welcoming and inclusive.

## Questions?

Open a [Discussion](https://github.com/MobileReality/mdma/discussions) or file an issue.
