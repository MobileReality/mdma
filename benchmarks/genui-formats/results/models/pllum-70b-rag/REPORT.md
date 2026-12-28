# PLLuM 70B RAG: MDMA single-model report

_Run 2026-12-11 · 90 generations · MDMA only · status: **waiting for the next PLLuM release**_

PLLuM is the Polish open LLM family built by a consortium led by Wrocław University of
Science and Technology ([CYFRAGOVPL on Hugging Face](https://huggingface.co/CYFRAGOVPL)).
We want Polish models in our generative-UI results, so we ran the MDMA half of the
[format benchmark](../../REPORT.md) against the instance CLARIN-PL hosts for the community.

This is **not** part of the main comparison. The model was reached through a different API
with a different prompt layout (see [How this run differs](#how-this-run-differs)), and only
MDMA was run, so the numbers below describe how MDMA behaves on this model today. They do not
rank PLLuM against other models or MDMA against other formats.

## Result

| Model | Renderable | "Every time" | Generations |
| --- | --- | --- | --- |
| **PLLuM 70B RAG** (this run) | **44.4%** | **11.1%** | 90 |
| Gemma-4-26B-A4B (main report, for reference) | 98.9% | 94.4% | 90 |
| Opus 5 (main report, for reference) | 100.0% | 94.4% | 90 |

Definitions as in the main report: **renderable** is the share of generations that parse and
validate with `@mobile-reality/mdma-validator`. **"Every time"** is the share of the 18
scenarios where all 5 repeats rendered. Auto-fix is off.

Only 2 of 18 scenarios rendered every time: `chart/minimal` and `button/adversarial`.

### By scenario family (renderable / scored)

| Family | PLLuM 70B RAG | Gemma-4-26B (reference) |
| --- | --- | --- |
| chart | 12/15 | 15/15 |
| button | 12/15 | 15/15 |
| data-table | 7/15 | 14/15 |
| tasklist | 4/15 | 15/15 |
| contact-form | 3/15 | 15/15 |
| callout | 2/15 | 15/15 |

### By variant

| Variant | Renderable |
| --- | --- |
| minimal | 16/30 |
| realistic | 15/30 |
| adversarial | 9/30 |

## What goes wrong

Failure counts across the 90 generations (one generation can carry several):

| Failure | Count | What it looks like |
| --- | --- | --- |
| parse-error | 29 | The YAML is usually fine; the fence around it is not. Typical cases: ` ```mdma ` opened twice in a row, or `type: form` written outside any fenced block. |
| schema-error | 22 | Valid YAML with fields the spec does not accept, e.g. a phone number as `type: number`. |
| no-structured-output | 21 | No MDMA block at all: a plain Markdown checklist, or a refusal such as "Sorry, but I'm not sure what you're asking." |
| off-task | 4 | Output unrelated to the request. |
| broken-reference | 2 | A component points at an id that does not exist. |
| truncated | 1 | Output cut off mid-block. |

Two patterns stand out:

- **The model knows the syntax but not the envelope.** Most parse errors would render after a
  mechanical fix of the fences. A prompt variant written for this model, or MDMA's auto-fix
  (off in all benchmark runs), would likely recover a share of them. Not measured yet.
- **Invented follow-up turns.** In roughly 9 of 90 responses (a text-pattern count, so
  approximate) the model finished a valid answer and then wrote a new, made-up user request
  and answered that too. The validator still passes some of these, so the renderable rate
  slightly flatters the model on content quality. This is probably encouraged by the prompt
  layout described below.

## How this run differs

| | Main report | This run |
| --- | --- | --- |
| Endpoint | OpenRouter, chat completions | CLARIN-PL chat API, `pllum_auth/single/chat/` (unofficial, logged-in session) |
| Model id | pinned provider id | `pllum`, shown in the UI as "PLLuM 70B RAG"; checkpoint **not confirmed** |
| System prompt | `system` message | **Prepended to the user message.** The API ignores its `system_prompt` field: a short rule placed there had no effect, while the same rule in the user message was followed. |
| Temperature | 0.7 | 0.7 (top_p 1) |
| max_tokens | 8192 | not settable; server default |
| Token usage | reported | not reported, so token and efficiency columns are empty |
| Concurrency | 6 | 1, with 3 s between requests (shared community instance) |
| Scenarios, repeats, validator | 18 × 5, MDMA validator | same |

Median latency was 18 s per generation, with a maximum of 152 s.

## What we have not tested

- **Other formats on PLLuM.** Without them we cannot tell whether 11.1% is a property of the
  model (weak structured output in general) or of MDMA on this model. This is the first thing
  to run next time.
- **A proper system prompt.** The prompt layout above is forced by the API.
- **Polish-language scenarios.** All 18 prompts are in English, as in the main report. All 90
  outputs came back in English.
- **Smaller or newer checkpoints** (`PLLuM-12B-instruct-2512`, `Llama-PLLuM-8B-instruct-2512`),
  which are on Hugging Face but not behind a hosted API we could use.

## Status: waiting for the next version

We are pausing PLLuM here and will re-run when one of these changes:

1. A new PLLuM release is available behind an API.
2. An endpoint that honours the system prompt (or a standard OpenAI-compatible endpoint).
3. Confirmation of which checkpoint serves `pllum` on chat.clarin-pl.eu.

On the MDMA side, the next run should also add a PLLuM author variant in `prompt-pack`, report
the result with and without auto-fix, and run at least OpenUI and json-render on the same
scenarios for context.

## Reproducing

The raw generations are in [`generations.jsonl`](generations.jsonl) in this folder (90
records; 5 earlier requests that hit the anonymous route's token limit are excluded).

The client for the CLARIN-PL chat API used in this run is not kept in the repository, because
the API is unofficial. The generations can still be re-scored offline with the MDMA validator
(`ADAPTER_BY_ID.mdma.validate` in `src/adapters`), the same way `src/score.ts` scores the main
ledger. A re-run on a future PLLuM release will go through `OPT_IN_MODELS` in `src/models.ts`
once the model is behind a supported endpoint.
