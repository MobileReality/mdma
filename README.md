<p align="center">
  <img src="assets/logo.svg" alt="MDMA Logo" width="160" />
</p>

<h1 align="center">MDMA</h1>
<p align="center">Markdown Document with Mounted Applications</p>
<p align="center">Interactive documents from Markdown. Built for next gen-apps</p>
<p align="center">
  <a href="https://mdma.software"><b>🌐 Website</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://mobilereality.github.io/mdma/"><b>🚀 Live Demo</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://mobilereality.github.io/mdma/#/docs"><b>📖 Docs</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://discord.gg/etGSuCuR7B"><b>💬 Discord</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://huggingface.co/MobileReality/mdma-gemma4-26b-dsl-unsloth-v1"><b>🤗 Model</b></a>
</p>




## Why MDMA?

AI conversations today are plain text — the user reads a response and manually acts on it. MDMA changes that. When an LLM knows the MDMA spec, it can respond with interactive components (forms, tables, approval gates) instead of just text. The conversation becomes actionable: the user fills out a form, approves a step, or reviews structured data — all inline, with a predictable schema that your app already knows how to render and process.

No custom UI per use case. No parsing free-form text. The AI generates structured, validated components and your frontend renders them instantly.

<p align="center">
  <img src="assets/mdma-3.gif" alt="MDMA Demo" width="800" />
</p>

## What is MDMA?

MDMA extends Markdown with interactive components defined in fenced `mdma` code blocks. A regular Markdown file becomes an interactive application:

````markdown
# Patient Intake

```mdma
type: form
id: intake-form
fields:
  - name: patient-name
    type: text
    label: "Full Name"
    required: true
    sensitive: true
  - name: email
    type: email
    label: "Email"
    required: true
    sensitive: true
  - name: reason
    type: textarea
    label: "Reason for Visit"
    required: true
onSubmit: submit-intake
```

```mdma
type: button
id: submit-btn
text: "Submit Intake Form"
variant: primary
onAction: submit
```
````


## Speed comparison

Same scenario, two models. GPT-5.5 and our own hosted MDMA-IL model.

Our model is available on Hugging Face: [MobileReality/mdma-gemma4-26b-dsl-unsloth-v1](https://huggingface.co/MobileReality/mdma-gemma4-26b-dsl-unsloth-v1)

| GPT-5.5 | Our own hosted model |
| :---: | :---: |
| <img src="assets/gpt-5.5.gif" width="100%"> | <img src="assets/own-model.gif" width="100%"> |


## MDMA_AUTHOR prompt matrix

Each cell shows the pass rate of the model-specialized MDMA_AUTHOR prompt variant on the listed eval suite.

✅ 100% on the suite.

🟡 Scoring between 80–99% on the suite.

🔴 Scoring below 80% on the suite.


| Variant | one-shot | one-shot with custom prompt | conversation | specific flow of conversation |
| :--- | :---: | :---: | :---: | :---: |
| **OpenAI** | | | | |
| `gpt-6.1-sol` | ✅ | ✅ | ✅ | ✅ |
| `gpt-6-sol` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.6-sol` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.6-terra` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.6-luna` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.5` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.4` | ✅ | ✅ † | ✅ † | ✅ † |
| `gpt-5.4-mini` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gpt-5.4-nano` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gpt-5.2` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5.1` | ✅ | ✅ | ✅ | ✅ |
| `gpt-5` \[i] | ✅ | ✅ | ✅ | ✅ |
| `gpt-5-mini` \[i] | ✅ | ✅ | ✅ \* | ✅ \* |
| `gpt-5-nano` \[i] | ✅ | ✅ | 🟡 \* | 🟡 \* |
| `gpt-4.1` | ✅ | ✅ | ✅ | ✅ |
| `gpt-4.1-mini` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gpt-4.1-nano` | ✅ | ✅ | ✅ \* | 🟡 \* |
| **Anthropic** | | | | |
| `claude-opus-5.5` | ✅ | ✅ | ✅ | ✅ |
| `claude-opus-5` | ✅ | ✅ | ✅ | ✅ |
| `claude-sonnet-5.5` § | ✅ | ✅ | ✅ | ✅ |
| `claude-sonnet-5` | ✅ | ✅ | ✅ | ✅ |
| `claude-haiku-5.5` | ✅ | ✅ | ✅ \* | ✅ \* |
| `claude-opus-4.8` | ✅ | ✅ | ✅ | ✅ |
| `claude-opus-4.7` | ✅ | ✅ | ✅ | ✅ |
| `claude-opus-4.6` | ✅ | ✅ | ✅ | ✅ |
| `claude-sonnet-4.6` | ✅ | ✅ | ✅ | ✅ |
| `claude-haiku-4.5` | ✅ | ✅ | ✅ \* | ✅ \* |
| `claude-fable-5` | ✅ | ✅ | ✅ | ✅ |
| **Google** | | | | |
| `gemini-3.8-flash` | ✅ | ✅ | ✅ | ✅ |
| `gemini-3.7-flash` | ✅ | ✅ | ✅ | ✅ |
| `gemini-3.5-flash` | ✅ | ✅ | ✅ | ✅ |
| `gemini-3.1-pro-preview` | ✅ | ✅ | ✅ | 🟡 ‡ |
| `gemini-3.1-pro-preview-customtools` | ✅ | ✅ | ✅ | ✅ |
| `gemini-3.1-flash-lite-preview` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gemini-3-flash-preview` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gemini-2.5-pro` | ✅ | ✅ | ✅ | ✅ |
| `gemini-2.5-flash` | ✅ | ✅ | ✅ \* | ✅ \* |
| `gemini-2.5-flash-lite` | ✅ | ✅ | ✅ \* | ✅ \* |
| **xAI** | | | | |
| `grok-4.3` \[i] | 🟡 | 🔴 | 🔴 | 🔴 |
| `grok-4.20` | ✅ | ✅ | ✅ | ✅ |
| `grok-4.7` | ✅ | ✅ | ✅ | ✅ |
| `grok-4.6` | ✅ | ✅ | ✅ | ✅ |
| `grok-4.5` | ✅ | ✅ | ✅ | ✅ |
| **Zhipu (z.ai)** | | | | |
| `glm-4-plus` | TBD | TBD | TBD | TBD |
| **Moonshot** | | | | |
| `kimi-k2` | TBD | TBD | TBD | TBD |
| **Alibaba** | | | | |
| `qwen3-max` | TBD | TBD | TBD | TBD |
| **MiniMax** | | | | |
| `minimax-m1` | TBD | TBD | TBD | TBD |
| **Other** | | | | |
| *model* | — | — | — | — |


> **Don't see your model?** Add a prompt variant under `packages/prompt-pack/src/prompts/mdma-author/<vendor>/` and open a PR — we'll run the eval suite and add it to this table.

† **gpt-5.4 intermittent duplication bug** — `gpt-5.4` passes one-shot evals reliably but shows a non-deterministic output duplication in multi-turn, custom-prompt, and flow evals (~7–15% of runs). The model generates a complete, correct response and then immediately re-emits the entire output verbatim, causing `[duplicate-ids]` validation errors. This is a known model-level issue unrelated to the prompt variant. See the [OpenAI community thread](https://community.openai.com/t/seeing-intermittent-duplicate-strings-in-gpt-5-4-responses/1376651) for details. If this affects your use case, prefer `gpt-5.5` or `gpt-5.2`.

‡ **gemini-3.1-pro-preview stochastic preamble loop** — on ~7–15% of flow-eval runs, the model emits a chain-of-thought as visible Markdown prose (e.g. `**Investigating Production Errors**` repeated 3–5 times) instead of opening a ```` ```mdma ```` block, producing either `[yaml-correctness: outside fenced block]` or `[duplicate-ids]` errors. Per Google's official Gemini 3 prompting guide, this is a model-level behavior driven by temperature/sampling — prompt-level fixes shift which test loops rather than eliminating the loops. If deterministic flow output matters, prefer `gemini-2.5-pro` for production multi-step flows.

\* Smaller / lower-tier models from any lab (OpenAI mini · nano, Anthropic Haiku, Google Gemini Flash, etc.) pass our eval suites, which exercise short, structured test cases. In longer real-world conversations they tend to hallucinate, forget earlier turns, or drift from the spec. For production use that involves multi-turn dialogue or stateful flows, prefer the flagship-tier model from the same family.

§ **claude-sonnet-5.5 `thinking` wording** — the shared description of the `thinking` component ("AI reasoning or thinking process") makes Sonnet 5.5's safety classifier answer with `stop_reason: refusal` (category `reasoning_extraction`; 7 of 20 benign requests on Anthropic's API, shown as `finish_reason: content_filter` through OpenRouter). The `claude-sonnet-5.5` variant describes it as a plan summary instead and scores 100% on Anthropic's own API. Some OpenRouter upstreams still return `content_filter` for this model; pin the provider to Anthropic or call the API directly.

\[i] Noticeably slow response times — single-turn responses commonly take tens of seconds and full eval runs measure in minutes.


## MDMA_FIXER prompt matrix

Each cell shows the pass rate of the model-specialized MDMA_FIXER prompt variant on the single-block fixer eval (16 tests covering structural fixes, bindings, PII, forms, tables/charts, approvals, and custom-component extraction). The fixer is what powers automatic repair of LLM output that fails `validate()` — every supported model lands at ✅ via model-tailored inline guards (no-leading-separator, preserve-input-structure, table-key-direction, replace-all-placeholders, fix-all-listed-errors, etc.).

✅ 100% on the single-block fixer eval (16/16).


| Variant | single-block fixer | notes for testing |
| :--- | :---: | :--- |
| **OpenAI** | | |
| `gpt-5.6-sol` | ✅ | |
| `gpt-5.6-terra` | ✅ | |
| `gpt-5.6-luna` | ✅ | |
| `gpt-5.5` | ✅ | |
| `gpt-5.4` | ✅ | |
| `gpt-5.4-mini` | ✅ | |
| `gpt-5.4-nano` | ✅ | |
| `gpt-5.2` | ✅ | |
| `gpt-5.1` | ✅ | |
| `gpt-5` | ✅ | |
| `gpt-5-mini` | ✅ | |
| `gpt-5-nano` | ✅ | |
| `gpt-4.1` | ✅ | |
| `gpt-4.1-mini` | ✅ | |
| `gpt-4.1-nano` | ✅ | |
| **Anthropic** | | |
| `claude-opus-4.8` | ✅ | |
| `claude-opus-4.7` | ✅ | |
| `claude-opus-4.6` | ✅ | |
| `claude-sonnet` | ✅ | catch-all variant — matches `claude-sonnet-4-5`, `claude-sonnet-4-6`, etc. |
| `claude-haiku` | ✅ | |
| `claude-fable-5` | ✅ ‡ | requires `reasoning.exclude: true` (wired in `evals/promptfooconfig.fixer.js`) |
| **Google** | | |
| `gemini-3.5-flash` | ✅ ‡ | requires `reasoning.exclude: true`; adds an inline no-leading-separator guard |
| `gemini-3.1-pro-preview` | ✅ ‡ | requires OpenRouter `reasoning.exclude: true` (already wired in `evals/promptfooconfig.fixer.js`) |
| `gemini-3.1-pro-preview-customtools` | ✅ ‡ | same `reasoning.exclude` requirement |
| `gemini-3.1-flash-lite-preview` | ✅ | |
| `gemini-3-flash-preview` | ✅ | |
| `gemini-2.5-pro` | ✅ ‡ | same `reasoning.exclude` requirement |
| `gemini-2.5-flash` | ✅ | |
| `gemini-2.5-flash-lite` | ✅ | |
| **xAI** | | |
| `grok-4.3` | ✅ ‡ | minimal prompt + `reasoning.exclude: true` — extra framing regresses Grok 4.3 |
| `grok-4.20` | ✅ | |
| `grok-4.5` | ✅ ‡ | requires `reasoning.exclude: true` (hidden-reasoning model) |

‡ Reasoning-token leak suppression — for reasoning-flavoured Gemini Pro variants and Grok 4.3, the fixer would otherwise see visible "Thinking: **Topic**" prose prepended to every response. The eval config sets `passthrough.reasoning.exclude: true` (and the demo's `usePreviewValidation` does the same per-provider) to strip reasoning tokens from the response body at the API layer rather than at the prompt layer.



## Components

10 built-in component types, all rendered out of the box by `@mobile-reality/mdma-renderer-react`:

| Component | Type key | Description |
|-----------|----------|-------------|
| **Form** | `form` | Multi-field forms with text, number, email, date, select, checkbox, textarea, and file fields. Supports validation, required fields, default values, and sensitive (PII) flags. Select options can be inline or loaded from an external data source. |
| **Button** | `button` | Action buttons with `primary`, `secondary`, `danger`, and `ghost` variants. |
| **Tasklist** | `tasklist` | Interactive checkbox task items with labels. |
| **Table** | `table` | Data tables with typed columns and row data, inline or from an [external data source](docs/guides/external-data-sources.md). |
| **Chart** | `chart` | **Table fallback by default** — renders chart data as a simple HTML table to avoid forcing a charting dependency (~400KB). Data can be inline CSV or an external data source. Override with your own renderer (e.g. recharts) via `customizations.components.chart` (see [Custom Chart Renderer](#custom-chart-renderer) below). |
| **Callout** | `callout` | Alert banners with `info`, `warning`, `error`, and `success` variants. Supports optional title and dismiss button. |
| **Approval Gate** | `approval-gate` | Approve/deny workflow gates with pending, approved, and denied states. |
| **Webhook** | `webhook` | Webhook triggers with idle, executing, success, and error status indicators. |
| **Thinking** | `thinking` | Collapsible thinking/reasoning blocks that show the AI's chain of thought. |
| **Custom** | `custom` | Host-extensible escape hatch — a stable envelope (`name` + open `props` + `actions`) that dispatches to a host-registered variant renderer. Register a variant's schema/behavior with `registerCustomComponent` and its renderer via `customizations.customVariants`. Use only when no built-in type fits. |

Additionally, standard **Markdown** content (headings, paragraphs, lists, code blocks, images, links, tables, etc.) is rendered inline between components.

### Custom Chart Renderer

The built-in chart renderer intentionally renders data as a plain table so the library stays lightweight. To get actual charts, register a custom renderer:

```tsx
import { MdmaDocument } from '@mobile-reality/mdma-renderer-react';
import { MyRechartsRenderer } from './MyRechartsRenderer';

function App({ ast, store }) {
  return (
    <MdmaDocument
      ast={ast}
      store={store}
      customizations={{
        components: {
          chart: MyRechartsRenderer,
        },
      }}
    />
  );
}
```

This pattern works for overriding any built-in component — pass a custom React component under `customizations.components.<type>`.

## Installation

```bash
# Core — parse and run MDMA documents
npm install @mobile-reality/mdma-parser @mobile-reality/mdma-runtime

# React rendering
npm install @mobile-reality/mdma-renderer-react

# AI authoring — system prompts for LLM-based generation
npm install @mobile-reality/mdma-prompt-pack

# Validation — static analysis for MDMA documents
npm install @mobile-reality/mdma-validator

# CLI — interactive prompt builder + document validation
npx @mobile-reality/mdma-cli
```

All packages are published under the [`@mobile-reality`](https://www.npmjs.com/org/mobile-reality) npm org.

## Usage

```typescript
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { remarkMdma } from '@mobile-reality/mdma-parser';
import { createDocumentStore } from '@mobile-reality/mdma-runtime';
import type { MdmaRoot } from '@mobile-reality/mdma-spec';

// 1. Parse markdown into AST
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMdma);
const tree = processor.parse(markdown);
const ast = (await processor.run(tree)) as MdmaRoot;

// 2. Create a reactive document store
const store = createDocumentStore(ast, {
  documentId: 'my-doc',
  sessionId: crypto.randomUUID(),
});

// 3. Subscribe to state changes
store.subscribe((state) => {
  console.log('Bindings:', state.bindings);
});

// 4. Dispatch user actions
store.dispatch({
  type: 'FIELD_CHANGED',
  componentId: 'intake-form',
  field: 'patient-name',
  value: 'Jane Doe',
});
```

### External Data

Tables, charts, and form selects can take their data from your system instead of from the model. The LLM writes `{ source, params }` and never the rows; you register what each source name means:

```typescript
import { createDocumentStore } from '@mobile-reality/mdma-runtime';
import { defineDataSource } from '@mobile-reality/mdma-spec';
import type { DataSourceResolver } from '@mobile-reality/mdma-spec';

const resolveIncidents: DataSourceResolver = async ({ params, page, pageSize }, { signal }) => {
  const query = new URLSearchParams({ status: String(params.status), page: String(page ?? 1) });
  if (pageSize) query.set('pageSize', String(pageSize));
  const response = await fetch(`/api/incidents?${query}`, { signal });
  const body = (await response.json()) as { items: unknown[]; count: number };
  return { rows: body.items, total: body.count };
};

const incidents = defineDataSource({
  name: 'incidents',
  description: 'Operational incidents raised against internal services.',
  kind: 'rows', // `rows` feed tables, `series` feed charts, `options` feed form selects
  columns: [{ key: 'title', type: 'string', sensitive: false }],
  params: [{ name: 'status', type: 'string', required: true, allowed: ['open', 'resolved'] }],
  resolve: resolveIncidents,
});

const store = createDocumentStore(ast, { dataSources: [incidents] });
```

Pass the same definitions to `buildSystemPrompt({ dataSources })`, to the validator as `dataSourceCatalog`, and to `buildFixerMessage(..., { dataSources })`. See the [External Data Sources guide](docs/guides/external-data-sources.md).

### In a Chat

```typescript
import { buildSystemPrompt, getAuthorPromptVariant } from '@mobile-reality/mdma-prompt-pack';

// Pick the prompt variant tuned for your model (falls back to default if unknown).
// Ids are listed in AUTHOR_PROMPT_VARIANTS, e.g. 'openai/gpt-6.1-sol', 'anthropic/opus-5.5',
// 'google/gemini-3.8-flash', 'x-ai/grok-4.7'.
const { prompt: authorPrompt } = getAuthorPromptVariant('openai/gpt-6.1-sol');

// Optionally layer a custom prompt on top for domain-specific generation
const systemPrompt = buildSystemPrompt({
  authorPrompt,
  customPrompt: `You are a bug tracking assistant. When a user reports a bug,
always generate a single form component matching this exact structure:

\`\`\`mdma
type: form
id: bug-report
fields:
  - name: title
    type: text
    label: "Bug Title"
    required: true
  - name: severity
    type: select
    label: "Severity"
    options:
      - { label: Critical, value: critical }
      - { label: High, value: high }
      - { label: Medium, value: medium }
      - { label: Low, value: low }
  - name: steps
    type: textarea
    label: "Steps to Reproduce"
    required: true
  - name: expected
    type: textarea
    label: "Expected Behavior"
  - name: actual
    type: textarea
    label: "Actual Behavior"
onSubmit: submit-bug-report
\`\`\``,
});

// Send to any OpenAI-compatible API
const response = await fetch('https://api.openai.com/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({
    model: 'gpt-6.1-sol',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: 'The login page crashes after entering my password.' },
    ],
  }),
});

// The LLM responds with regular markdown containing ```mdma blocks
// Parse it into an AST + store as shown above
```

`getAuthorPromptVariant(id)` looks the id up in `AUTHOR_PROMPT_VARIANTS` and falls back to `default` for an unknown id. The demo app does the same for you: picking a model in its chat or agent settings selects the matching variant (`openai/gpt-6.1-sol`, `anthropic/opus-5.5`, `google/gemini-3.8-flash`, `x-ai/grok-4.7`, and so on) through its model-to-variant mapping, and you can still override the variant by hand.

### React

```tsx
import { MdmaDocument } from '@mobile-reality/mdma-renderer-react';
import '@mobile-reality/mdma-renderer-react/styles.css'; // default styles

function App({ ast, store }) {
  return <MdmaDocument ast={ast} store={store} />;
}
```

> **Note:** The `styles.css` import provides default styling for all MDMA components (forms, tables, callouts, animations, etc.). It's optional — you can write your own styles targeting the `.mdma-*` CSS classes instead.

### Theming

Every renderer accepts a `theme` (a prop on `MdmaDocument`, or an option to `mountMdmaDocument` in the vanilla renderer), so theming is entirely opt-in — omit it and you get the default light look. Pass a built-in palette, follow the OS preference, or hand over a full custom token object:

```tsx
<MdmaDocument ast={ast} store={store} theme="dark" />   // built-in dark palette
<MdmaDocument ast={ast} store={store} theme="auto" />   // follows OS light/dark
<MdmaDocument ast={ast} store={store} theme={myTheme} /> // custom MdmaTheme tokens
```

The web renderers (`renderer-react`, `renderer-vue`, `renderer-vanilla`) and the native one (`renderer-react-native`) share the same `MdmaTheme` token shape, so a theme object is portable between them. On the web, tokens are applied as `--mdma-*` CSS variables (still fully overridable in your own CSS); on native, renderers read them via `useMdmaTheme()`. See the [Theming guide](docs/guides/theming.md) for the full token reference.

## Packages

| Package | Description |
|---------|-------------|
| `@mobile-reality/mdma-spec` | The foundation of the MDMA ecosystem — Zod schemas, TypeScript types, and AST definitions for all 10 component types. Every other package depends on spec for validation and type safety. |
| `@mobile-reality/mdma-parser` | A remark plugin that transforms standard Markdown into an MDMA-extended AST. Extracts `mdma` code blocks, validates YAML against component schemas, and builds a binding dependency graph. |
| `@mobile-reality/mdma-runtime` | Headless state management engine for MDMA documents — like a mini state specialized for interactive documents. Manages reactive bindings, dispatches actions, enforces environment policies, and writes every event to a tamper-evident audit log with automatic PII redaction. |
| `@mobile-reality/mdma-attachables-core` | Handlers for 7 of the 10 component types — the ones that manage state (form, button, tasklist, table, callout, approval-gate, webhook). Chart and thinking are display-only and rendered directly without state handlers. |
| `@mobile-reality/mdma-renderer-react` | React rendering layer with components for all 10 MDMA types and hooks for state access. Provides `MdmaDocument` for full-document rendering and `useComponentState`/`useBinding` for fine-grained reactivity. |
| `@mobile-reality/mdma-renderer-vue` | Vue 3 rendering layer — the same surface as the React renderer, in Vue idiom: `MdmaDocument`, `MdmaBlock`, and composables (`useComponentState`/`useBinding`) that return `ComputedRef`s. Ships the same `styles.css`, so a theme is portable between the two web renderers. |
| `@mobile-reality/mdma-renderer-vanilla` | Framework-free rendering layer — plain DOM, no React or Vue. `mountMdmaDocument(container, { ast, store })` returns a handle you feed new ASTs to; renderers own their elements and update in place, so focus and in-progress form values survive the re-parses a streamed reply produces. Ships the same `styles.css` as the other web renderers. |
| `@mobile-reality/mdma-prompt-pack` | System prompts that teach LLMs how to author valid MDMA documents. Ships model-specialised variants for OpenAI (GPT-4.1 through GPT-6.1), Anthropic (Haiku, Sonnet, Opus 4.6 to 5.5, Fable 5), Google (Gemini 2.5 to 3.8, Gemma), xAI (Grok 4.3 to 4.7), and our MDMA-IL model — select one with `getAuthorPromptVariant(modelId)`. Exports `buildSystemPrompt()` to combine the variant with optional custom instructions for domain-specific generation. |
| `@mobile-reality/mdma-validator` | Static analysis engine with 18 lint rules covering YAML correctness, schema conformance, ID uniqueness, binding syntax, action references, PII sensitivity, expected component verification, and flow ordering. Includes 6 auto-fix strategies and fuzzy type/ID suggestions. Powers programmatic validation in CI pipelines and custom tooling. |
| `@mobile-reality/mdma-cli` | Interactive CLI tool for creating custom MDMA prompts. Opens a local web app where you visually select components, configure fields, set domain rules and trigger conditions, then an LLM generates a tailored `customPrompt` for use with `buildSystemPrompt()`. Also includes a `validate` command for static document analysis and a `prompt` command that prints the system prompt; both take an external data source catalog via `--data-sources`. |
| `@mobile-reality/mdma-mcp` | MCP (Model Context Protocol) server that exposes MDMA spec, prompts, and tooling to AI assistants. Tools: `get-spec`, `get-prompt` (with optional `variantId` for model-optimised prompts), `list-prompt-variants`, `build-system-prompt` (with optional external `dataSources` catalog), `validate-prompt`, `list-packages`, `list-docs`, `get-doc`. Works with Claude Desktop, VS Code, Cursor, and any MCP-compatible client. |

## Architecture

```
@mobile-reality/mdma-spec                  Format specification + Zod schemas
  ├── @mobile-reality/mdma-parser          Markdown → MDMA AST (remark plugin)
  ├── @mobile-reality/mdma-prompt-pack     AI authoring prompts
  ├── @mobile-reality/mdma-validator       Document validation
  └── @mobile-reality/mdma-runtime         State / events / policy engine
        └── @mobile-reality/mdma-attachables-core   Component handlers
              ├── @mobile-reality/mdma-renderer-react   React components
              ├── @mobile-reality/mdma-renderer-vue     Vue 3 components
              └── @mobile-reality/mdma-renderer-vanilla Plain DOM, no framework
@mobile-reality/mdma-cli                   CLI prompt builder + validation
@mobile-reality/mdma-mcp                   MCP server for AI assistants
```

## Getting Started

```bash
pnpm install
pnpm build
pnpm test
```

## CLI

Interactive prompt builder for creating custom MDMA prompts.

```bash
# Run the prompt builder — opens a web app in your browser
npx @mobile-reality/mdma-cli

# Validate MDMA documents
npx @mobile-reality/mdma-cli validate "docs/**/*.md"
npx @mobile-reality/mdma-cli validate "docs/**/*.md" --fix  # auto-fix issues
npx @mobile-reality/mdma-cli validate "docs/**/*.md" --json # JSON output

# Check { source, params } refs against a catalog of external data sources
npx @mobile-reality/mdma-cli validate "docs/**/*.md" --data-sources ./data-sources.json

# Print the system prompt, including the data source catalog
npx @mobile-reality/mdma-cli prompt --data-sources ./data-sources.json
```

`--data-sources` reads a JSON array of data source definitions without `resolve`, i.e. the descriptors you register on the store: `name`, `kind` (`rows` for `table.data`, `series` for `chart.data`, `options` for form select `options`), `columns` and `params`. Run `mdma prompt --help` or `mdma validate --help` for the file shape.

```json
[
  {
    "name": "incidents",
    "kind": "rows",
    "columns": [{ "key": "title", "type": "string" }],
    "params": [{ "name": "status", "type": "string", "required": true }]
  }
]
```

The prompt builder walks you through:
1. **Pick components** — select from the MDMA component types the builder offers (form, table, approval-gate, etc.)
2. **Configure** — define fields, options, roles, sensitive flags, and business rules
3. **Set triggers** — specify when the AI should generate MDMA components (keywords, contextual conditions)
4. **Generate** — an LLM creates a tailored `customPrompt` based on your configuration
5. **Export** — copy the result and use it in your app:

```typescript
import { buildSystemPrompt } from '@mobile-reality/mdma-prompt-pack';

const systemPrompt = buildSystemPrompt({
  customPrompt: '<paste generated prompt here>',
});
```

The prompt that drives the generation, `MASTER_PROMPT`, also ships model-specialised variants you can import to run the generation yourself: `@mobile-reality/mdma-cli/prompts/anthropic/{haiku,sonnet,sonnet-5.5,opus}` and `@mobile-reality/mdma-cli/prompts/google/gemma` (exports `MASTER_PROMPT_HAIKU`, `MASTER_PROMPT_SONNET_5_5`, and so on). Claude Sonnet 5.5 has its own variant because it refuses system prompts that ask it to write out its reasoning, so there the `thinking` component is described as a plan summary. Other models, including GPT, Gemini and Grok, use the default `MASTER_PROMPT`.

## Validator

Static analysis engine for MDMA documents. Validates structure, catches common LLM mistakes, and auto-fixes what it can.

```typescript
import { validate } from '@mobile-reality/mdma-validator';

const result = validate(markdown);
// result.ok        — true if no unfixed errors
// result.issues    — all issues found
// result.output    — auto-fixed markdown
// result.fixCount  — number of issues auto-fixed
```

### Rules

Every rule can be individually disabled via the `exclude` option:

```typescript
const result = validate(markdown, {
  exclude: ['thinking-block', 'placeholder-content'],
});
```

| Rule | Severity | Auto-fix | Description |
|------|----------|----------|-------------|
| `yaml-correctness` | error | -- | YAML parses successfully. Detects and auto-splits multi-component blocks, strips `---` separators LLMs insert. |
| `field-name-typos` | warning | -- | Common field name mistakes: `roles` -> `allowedRoles`, `onClick` -> `onAction`, `submit` -> `onSubmit`. |
| `schema-conformance` | error | yes | Component type exists and data conforms to its Zod schema. Suggests closest type via fuzzy matching (e.g. `"frm"` -> `did you mean "form"?`) and lists all valid types. |
| `duplicate-ids` | error | yes | All component IDs are unique. Auto-fix appends `-1`, `-2` suffixes. |
| `id-format` | warning | yes | IDs follow kebab-case (`my-component-id`). Auto-fix converts camelCase, snake_case, PascalCase and updates all references. |
| `binding-syntax` | error/warning | yes | `{{binding}}` expressions are well-formed. Catches empty `{{ }}`, extra whitespace `{{ path }}`, and single-brace `{path}`. |
| `form-submit-action` | error | -- | Every `type: form` component declares a non-empty `onSubmit` action. |
| `sensitive-flags` | warning | yes | Form fields and table columns with PII-like names (email, phone, ssn, address, etc.) have `sensitive: true`. Supports custom PII patterns. |
| `required-markers` | info | -- | Suggests `required: true` for fields named `name`, `email`, `title`, `summary`. |
| `thinking-block` | warning/info | -- | If a thinking block is present, it should be the first component and only one should exist. |
| `table-data-keys` | warning | -- | Data row keys match defined column keys. Flags extra keys and columns with no matching data. |
| `select-options` | warning | -- | `type: select` fields have `options` defined as `[{label, value}]` objects. |
| `chart-validation` | warning | -- | Chart CSV data has headers + data rows. `xAxis`/`yAxis` reference actual CSV column headers. |
| `placeholder-content` | info | -- | Catches `TODO`, `TBD`, `FIXME`, `...`, `lorem ipsum` in content fields. |
| `flow-ordering` | warning | -- | Forward-only action references (targets defined later in the document), no circular refs, and multi-step flows flagged to be split across messages. |
| `single-interactive-component` | warning | -- | At most one interactive component (form, button, webhook, approval-gate, tasklist) per message. |
| `data-source` | error | -- | `{ source, params }` refs on table `data`, chart `data`, and select `options` name a source. With a `dataSourceCatalog`, also checks the source exists and is of the right kind, declared and required params, types, `allowed` values, and that table columns and chart axes exist in the source. |
| `expected-components` | error | -- | Verifies that components present in the message match their expected types, form fields, and table columns. Components not in the message are silently skipped — useful for multi-turn flows where you pass all expected components upfront. |

### Auto-fix Pipeline

When `autoFix: true` (default), 6 fix strategies run in strict dependency order:

1. **thinking-block** — merge stray thinking blocks into one and move it to the top
2. **id-format** — normalize IDs to kebab-case, update all cross-references
3. **duplicate-ids** — deduplicate after normalization
4. **binding-syntax** — fix `{x}` -> `{{x}}`, strip whitespace
5. **sensitive-flags** — add `sensitive: true` to PII fields
6. **schema-conformance** — patch missing labels/headers/content, infer field types, wrap bare bindings, re-validate with Zod

### Expected Components

When you need to guarantee that the LLM generates specific critical components for the user (e.g. a form with required fields, a table with specific columns), pass their expected shapes to the validator. The rule only validates components that are actually present in the current message — components not found are silently skipped. This makes it safe to pass the full set of expected components across a multi-turn flow:

```typescript
// Define all expected components once (e.g. from a blueprint or flow definition)
const expectedComponents = {
  'contact-form': {
    type: 'form',
    fields: ['email', 'phone', 'full-name'],
  },
  'approval-gate': { type: 'approval-gate' },
  'submit-btn': { type: 'button' },
};

// Pass the same set to every message — the rule checks only what's present
const result = validate(message1, { expectedComponents });
// Message 1 contains contact-form → validates type + fields
// approval-gate and submit-btn not in this message → skipped

const result2 = validate(message2, { expectedComponents });
// Message 2 contains approval-gate → validates type
// contact-form and submit-btn not in this message → skipped
```

For each component found in the message, the rule checks:
- Is the type correct?
- Are all expected form fields present? (lists available fields on mismatch)
- Are all expected table columns present? (lists available columns on mismatch)

### LLM Error Recovery

`validate()` handles three common LLM mistakes automatically during block extraction. The colon-space fix is part of `@mobile-reality/mdma-parser`, so it also applies when you only parse; the other two are done by the validator alone:

- **Colon-space in values** — `label: Step 1: Enter info` auto-quoted to `label: "Step 1: Enter info"`
- **YAML `---` separators** — stripped when the block does not parse as written
- **Multiple components in one block** — split at each root-level `type:` line into separate blocks

## MCP Server

MCP (Model Context Protocol) server that lets AI assistants understand and work with MDMA.

### Setup

Add to your AI tool config (Claude Desktop, VS Code, Cursor, etc.):

```json
{
  "mcpServers": {
    "mdma": {
      "command": "npx",
      "args": ["@mobile-reality/mdma-mcp"]
    }
  }
}
```

### Tools

| Tool | Description |
|------|-------------|
| `get-spec` | Returns the full MDMA specification: component types, JSON schemas, binding syntax, external data sources (`{ source, params }` refs and the `rows` / `series` / `options` kinds), and authoring rules |
| `get-prompt` | Returns a named prompt (`mdma-author`, `mdma-reviewer`, or `mdma-fixer`). For `mdma-author`, accepts an optional `variantId` (e.g. `google/gemini-2.5-pro`) to return the model-optimised variant |
| `list-prompt-variants` | Returns all available `MDMA_AUTHOR` prompt variants (id, label, description) — use the id with `get-prompt` to fetch the model-optimised prompt |
| `build-system-prompt` | Generates a custom MDMA prompt from structured input (domain, components, fields, steps, business rules). Pass `dataSources` (an external data-source catalog of `rows` / `series` / `options` entries) to get the full system prompt with the catalog and the rule to reference data via `{ source, params }`. |
| `validate-prompt` | Validates a custom prompt against MDMA conventions — returns warnings, suggestions, and constraint reference |
| `list-packages` | Returns all MDMA packages with purpose, install command, and usage example |
| `list-docs` | Returns the catalog of MDMA documentation files (path, title, description) available for fetching from the public GitHub repo |
| `get-doc` | Fetches the latest version of an MDMA documentation file from `raw.githubusercontent.com/MobileReality/mdma`. Supports optional `ref` (branch/tag/SHA, defaults to `main`) |

### Example: Building a prompt with structured input

An AI agent calls `build-system-prompt` with:

```json
{
  "domain": "HR onboarding",
  "components": ["form", "approval-gate", "webhook"],
  "fields": [
    { "name": "email", "type": "email", "sensitive": true, "required": true },
    { "name": "department", "type": "select", "options": ["Engineering", "Marketing"] }
  ],
  "steps": [
    { "label": "Registration", "description": "Employee fills in personal details" },
    { "label": "Approval", "description": "Manager reviews and approves" }
  ],
  "businessRules": "All PII fields must be marked sensitive."
}
```

The tool returns a structured custom prompt ready to use with `buildSystemPrompt({ customPrompt })`.

### Testing locally

```bash
npx @modelcontextprotocol/inspector node packages/mcp/dist/bin/mdma-mcp.js
```

### MCP vs No-MCP: Agent Implementation Comparison

We tested building the same MDMA chat app with two AI agents — one with the MCP server enabled, one without. Here's what happened:

| Aspect | With MCP | Without MCP |
|--------|----------|-------------|
| **Package discovery** | Agent called `list-packages` — got all 9 packages with install commands and usage in one step | Agent had to read README, explore repo, and piece together which packages exist |
| **Spec knowledge** | Agent called `get-spec` — received all 10 component types with JSON schemas, binding syntax, and authoring rules | Agent had to read source files across multiple packages to understand component types |
| **Prompt setup** | Agent called `get-prompt("mdma-author")` — got the exact system prompt ready to use | Agent had to find `mdma-prompt-pack`, understand `buildSystemPrompt()`, and figure out how to use it |
| **Time to working app** | Agent knew the right packages, APIs, and patterns from the start — fewer wrong turns | Agent spent significant time exploring, reading docs, and backtracking on wrong approaches |
| **Code quality** | Focused implementation — agent used exactly the right APIs because MCP told it what exists | More verbose — agent implemented some things manually that packages already provided |

**Key takeaway:** The MCP server eliminated the discovery phase entirely. Instead of the agent reading source code to understand MDMA, it called 3 tools (`list-packages` → `get-spec` → `get-prompt`) and had complete, structured knowledge of the ecosystem within seconds.


## Skills

Agent-authoring guidance packaged as a portable [Agent Skill](https://docs.claude.com/en/docs/claude-code/skills) (compatible with Claude Code, the Agent SDK, and any harness that consumes `SKILL.md`).

| Skill | Path | Purpose |
|-------|------|---------|
| `mdma-integration` | [skills/mdma-integration/SKILL.md](skills/mdma-integration/SKILL.md) | Teaches agents how to integrate MDMA into an application — package selection, parse → store → render wiring, LLM streaming (with the `updateAst` reparse pattern), custom components, prompt authoring & maintenance, CI validation, and MCP exposure. |

The skill is intentionally portable: every code sample is inline and every reference uses `@mobile-reality/mdma-*` package names, so it works when dropped into a project that only installs the published packages. Drop the folder into `.claude/skills/` (Claude Code), your Agent SDK skills directory, or any compatible location.

Paired with the MCP server, an agent gets both *how to think about the integration* (skill) and *live access to spec, prompts, and docs* (MCP tools) — the skill tells it to call `buildSystemPrompt` / `validate` / `updateAst`, and the MCP tools give it the actual spec and docs to do so correctly.


## Evals

LLM evaluation suite using [promptfoo](https://www.promptfoo.dev/) to verify MDMA generation quality.

```bash
# Run base eval suite (25 tests)
pnpm eval

# Run custom system prompt tests (10 tests)
pnpm eval:custom

# Run multi-turn conversation tests (25 turns across 11 conversations)
pnpm eval:conversation

# Run prompt builder tests (25 tests)
pnpm eval:prompt-builder

# Run all eval suites
pnpm eval:all

# View results in browser
pnpm eval:view
```

## Key Features

- **Deterministic parsing** — Markdown + YAML, no runtime JS in documents
- **PII protection** — Automatic detection + redaction (hash, mask, omit)
- **Audit trail** — Append-only event log with tamper-evident hash chaining
- **Policy engine** — Allow/deny rules per action and environment
- **AI authoring** — System prompts for AI-assisted document creation

## Initial Roadmap

### v0.2 — Developer Experience
- [x] More examples (14 real-world use cases)
- [x] CLI tool for prompt creation (MDMA flows)
- [x] Improved validator
- [x] Added MCP
- [x] Added Skills for Agentic usage
- [x] Improved error messages in parser
- [x] File upload field type for forms

### v0.3 — AI & Generation
- [x] Multi-model eval coverage (Claude, GPT, Gemini, Grok)
- [x] Prompt tuning toolkit — test and compare custom prompts
- [x] Agent-friendly SDK — let AI agent generate your MDMA
- [x] Validator tests & Fixer evals
- [ ] Integrations
- [ ] Webhook execution engine (real HTTP calls in production environments)

### v1.0 — Production Ready
- [ ] Stable API with semantic versioning guarantees
- [ ] E2E test suite for full document workflows
- [ ] Performance benchmarks and optimization
- [ ] Migration guides between versions
- [ ] Blueprints promoted from experimental to stable

### Future
- [ ] Collaborative editing (multiplayer document state)
- [ ] Custom component marketplace
- [ ] Audit trail dashboard UI
- [ ] HIPAA / SOC 2 compliance documentation

## Tech Stack

TypeScript monorepo — pnpm workspaces, Turborepo, Zod, React, Vitest, remark

## Built by Mobile Reality

MDMA is built and maintained by [Mobile Reality](https://themobilereality.com/services/ai-automation-agency) — an AI automation agency specializing in AI agent development, custom software, and enterprise automation. We use MDMA in production across fintech and proptech projects.

**Read more:**
- [LLM Interface: The Missing Layer Between Your AI Model and Your Users](https://themobilereality.com/blog/ai/llm-interface)
- [Structured LLM Output Without JSON Schemas](https://themobilereality.com/blog/ai/structured-output-llm)
- [Generative UI: How AI Creates Dynamic User Interfaces](https://themobilereality.com/blog/ai/generative-ui-ai)

## License

MIT

---

<p align="center">Made with ❤️ by <a href="https://themobilereality.com/">Mobile Reality</a></p>
