/**
 * Static registry of every available MDMA Author Prompt variant.
 *
 * The evals harness discovers variants by walking the filesystem, but
 * downstream consumers (the demo, web apps, CLI) can't do that. This
 * registry is a hand-curated list — when a new variant ships under
 * `<vendor>/<model>.ts`, add a corresponding entry here so it shows up
 * in the demo's "System Prompt" picker.
 */

import { MDMA_AUTHOR_PROMPT_HAIKU } from './anthropic/haiku.js';
import { MDMA_AUTHOR_PROMPT_OPUS_4_6 } from './anthropic/opus-4.6.js';
import { MDMA_AUTHOR_PROMPT_OPUS_4_7 } from './anthropic/opus-4.7.js';
import { MDMA_AUTHOR_PROMPT_SONNET } from './anthropic/sonnet.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_2_5_FLASH } from './google/gemini-2.5-flash.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_2_5_FLASH_LITE } from './google/gemini-2.5-flash-lite.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_2_5_PRO } from './google/gemini-2.5-pro.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_FLASH_PREVIEW } from './google/gemini-3-flash-preview.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_1_FLASH_LITE_PREVIEW } from './google/gemini-3.1-flash-lite-preview.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_1_PRO_PREVIEW_CUSTOMTOOLS } from './google/gemini-3.1-pro-preview-customtools.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_1_PRO_PREVIEW } from './google/gemini-3.1-pro-preview.js';
import { MDMA_AUTHOR_PROMPT_GEMMA } from './google/gemma.js';
import { MDMA_AUTHOR_PROMPT } from './default.js';
import { MDMA_AUTHOR_PROMPT_MDMA_IL } from './mobile-reality/mdma-il.js';
import { MDMA_AUTHOR_PROMPT_BIELIK } from './speakleash/bielik.js';
import { MDMA_AUTHOR_PROMPT_GPT_4_1 } from './openai/gpt-4.1.js';
import { MDMA_AUTHOR_PROMPT_GPT_4_1_MINI } from './openai/gpt-4.1-mini.js';
import { MDMA_AUTHOR_PROMPT_GPT_4_1_NANO } from './openai/gpt-4.1-nano.js';
import { MDMA_AUTHOR_PROMPT_GPT_5 } from './openai/gpt-5.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_MINI } from './openai/gpt-5-mini.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_NANO } from './openai/gpt-5-nano.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_1 } from './openai/gpt-5.1.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_2 } from './openai/gpt-5.2.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_4 } from './openai/gpt-5.4.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_4_MINI } from './openai/gpt-5.4-mini.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_4_NANO } from './openai/gpt-5.4-nano.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_5 } from './openai/gpt-5.5.js';
import { MDMA_AUTHOR_PROMPT_GROK_4_3 } from './x-ai/grok-4.3.js';
import { MDMA_AUTHOR_PROMPT_GROK_4_20 } from './x-ai/grok-4.20.js';
import { MDMA_AUTHOR_PROMPT_OPUS_4_8 } from './anthropic/opus-4.8.js';
import { MDMA_AUTHOR_PROMPT_FABLE_5 } from './anthropic/fable-5.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_5_FLASH } from './google/gemini-3.5-flash.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_6_SOL } from './openai/gpt-5.6-sol.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_6_TERRA } from './openai/gpt-5.6-terra.js';
import { MDMA_AUTHOR_PROMPT_GPT_5_6_LUNA } from './openai/gpt-5.6-luna.js';
import { MDMA_AUTHOR_PROMPT_GROK_4_5 } from './x-ai/grok-4.5.js';
import { MDMA_AUTHOR_PROMPT_GPT_6_SOL } from './openai/gpt-6-sol.js';
import { MDMA_AUTHOR_PROMPT_GPT_6_1_SOL } from './openai/gpt-6.1-sol.js';
import { MDMA_AUTHOR_PROMPT_SONNET_5 } from './anthropic/sonnet-5.js';
import { MDMA_AUTHOR_PROMPT_SONNET_5_5 } from './anthropic/sonnet-5.5.js';
import { MDMA_AUTHOR_PROMPT_OPUS_5 } from './anthropic/opus-5.js';
import { MDMA_AUTHOR_PROMPT_OPUS_5_5 } from './anthropic/opus-5.5.js';
import { MDMA_AUTHOR_PROMPT_HAIKU_5_5 } from './anthropic/haiku-5.5.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_7_FLASH } from './google/gemini-3.7-flash.js';
import { MDMA_AUTHOR_PROMPT_GEMINI_3_8_FLASH } from './google/gemini-3.8-flash.js';
import { MDMA_AUTHOR_PROMPT_GROK_4_6 } from './x-ai/grok-4.6.js';
import { MDMA_AUTHOR_PROMPT_GROK_4_7 } from './x-ai/grok-4.7.js';

export interface AuthorPromptVariant {
  /** Stable id, persisted in user settings (e.g. "default", "anthropic/haiku"). */
  id: string;
  /** Human-readable label shown in the picker. */
  label: string;
  /** Short description explaining what the variant is tuned for. */
  description: string;
  /** The prompt content to pass into `buildSystemPrompt({ authorPrompt })`. */
  prompt: string;
}

export const AUTHOR_PROMPT_VARIANTS: AuthorPromptVariant[] = [
  {
    id: 'default',
    label: 'Default',
    description:
      'Canonical prompt without any model-specific tuning. A strong generalist, but newer models may benefit from the tuned variants below.',
    prompt: MDMA_AUTHOR_PROMPT,
  },
  {
    id: 'anthropic/haiku',
    label: 'Anthropic — Claude Haiku',
    description: 'XML-tagged framing (<output_format>, <self_check>) tuned for Claude Haiku.',
    prompt: MDMA_AUTHOR_PROMPT_HAIKU,
  },
  {
    id: 'anthropic/sonnet',
    label: 'Anthropic — Claude Sonnet',
    description: 'Same Anthropic-styled framing as Haiku — placeholder for Sonnet-specific tuning.',
    prompt: MDMA_AUTHOR_PROMPT_SONNET,
  },
  {
    id: 'anthropic/opus-4.8',
    label: 'Anthropic — Claude Opus 4.8',
    description: 'Flagship Opus — same Anthropic-styled framing as opus-4.7 (<scope_discipline>).',
    prompt: MDMA_AUTHOR_PROMPT_OPUS_4_8,
  },
  {
    id: 'anthropic/fable-5',
    label: 'Anthropic — Fable 5',
    description: 'Fable 5 — Anthropic flagship composition (<output_format> + <scope_discipline>).',
    prompt: MDMA_AUTHOR_PROMPT_FABLE_5,
  },
  {
    id: 'anthropic/opus-4.7',
    label: 'Anthropic — Claude Opus 4.7',
    description: 'Flagship Opus — Anthropic-styled framing + <scope_discipline>.',
    prompt: MDMA_AUTHOR_PROMPT_OPUS_4_7,
  },
  {
    id: 'anthropic/opus-4.6',
    label: 'Anthropic — Claude Opus 4.6',
    description:
      'Older Opus tier — same framing as opus-4.7.ts (<scope_discipline> + Anthropic wrapping).',
    prompt: MDMA_AUTHOR_PROMPT_OPUS_4_6,
  },
  {
    id: 'google/gemini-3.5-flash',
    label: 'Google — Gemini 3.5 Flash',
    description:
      'Flash tier — Gemini-native framing with all negative-constraint blocks plus <emit_component> (forces the ```mdma block instead of describing it in prose during multi-turn flows).',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_5_FLASH,
  },
  {
    id: 'google/gemini-2.5-pro',
    label: 'Google — Gemini 2.5 Pro',
    description:
      'Previous-generation Pro — same Gemini-native composition as Gemini 3.1 Pro (Markdown framing, end-placed constraints).',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_2_5_PRO,
  },
  {
    id: 'google/gemini-2.5-flash',
    label: 'Google — Gemini 2.5 Flash',
    description:
      'Previous-generation mid-tier Flash — all three negative-constraint blocks (fence closing + scope + select options) as defensive default.',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_2_5_FLASH,
  },
  {
    id: 'google/gemini-2.5-flash-lite',
    label: 'Google — Gemini 2.5 Flash-Lite',
    description:
      'Previous-generation smallest-tier Flash-Lite — same defensive composition as 2.5 Flash; reserved its own file in case eval data later requires a divergent tuning.',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_2_5_FLASH_LITE,
  },
  {
    id: 'google/gemini-3.1-pro-preview',
    label: 'Google — Gemini 3.1 Pro (Preview)',
    description:
      "Gemini-native framing — Markdown headers (no XML), constraints placed at the END per Google's Gemini 3 prompting guide.",
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_1_PRO_PREVIEW,
  },
  {
    id: 'google/gemma',
    label: 'Google — Gemma',
    description:
      'Open-weights Gemma family (Gemma 4 26B-a4b / 31B, Gemma 3n 4B). Gemini-native Markdown framing with all defensive blocks bundled (fence closing, scope discipline, string select values) for the open-model tier.',
    prompt: MDMA_AUTHOR_PROMPT_GEMMA,
  },
  {
    id: 'speakleash/bielik',
    label: 'SpeakLeash — Bielik',
    description:
      'Polish open-weights Bielik 11B v3.x. Targets its measured mistakes: checklists as Markdown instead of tasklist, CSV table data, invalid callout variants and field types, missing onSubmit, repeated documents.',
    prompt: MDMA_AUTHOR_PROMPT_BIELIK,
  },
  {
    id: 'mobile-reality/mdma-il',
    label: 'Mobile Reality — MDMA-IL model',
    description:
      'Our self-hosted MDMA-IL DSL models (E4B mdma-v3 / 31B mdma-31b). Reads an MDMA-IL DSL intent (grammar + worked examples are in the prompt) and returns MDMA. The DSL grammar section is required — a prompt without it is out-of-distribution. Endpoint also requires temperature 0 + chat_template_kwargs.enable_thinking=false.',
    prompt: MDMA_AUTHOR_PROMPT_MDMA_IL,
  },
  {
    id: 'google/gemini-3.1-pro-preview-customtools',
    label: 'Google — Gemini 3.1 Pro Custom Tools (Preview)',
    description:
      'Pro tuning that prefers user-defined tools — re-exports the Pro variant since MDMA authoring does not use tool calling.',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_1_PRO_PREVIEW_CUSTOMTOOLS,
  },
  {
    id: 'google/gemini-3-flash-preview',
    label: 'Google — Gemini 3 Flash (Preview)',
    description:
      'Mid-tier Gemini — all three negative-constraint blocks (fence closing + scope + select options) as defensive default.',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_FLASH_PREVIEW,
  },
  {
    id: 'google/gemini-3.1-flash-lite-preview',
    label: 'Google — Gemini 3.1 Flash-Lite (Preview)',
    description:
      'Smaller-tier Gemini — same Markdown framing as Pro plus all three negative-constraint blocks (fence closing + scope + select options).',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_1_FLASH_LITE_PREVIEW,
  },
  {
    id: 'openai/gpt-5',
    label: 'OpenAI — GPT-5',
    description:
      'Flagship-tier framing: <scope_discipline> + <select_options>. No <fence_closing>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5,
  },
  {
    id: 'openai/gpt-5.6-sol',
    label: 'OpenAI — GPT-5.6 Sol',
    description:
      'GPT-5.6 sibling — proven gpt-5.5 flagship framing (<scope_discipline> + <component_types> + <single_interactive> + <select_options>) plus <custom_usage>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_6_SOL,
  },
  {
    id: 'openai/gpt-5.6-terra',
    label: 'OpenAI — GPT-5.6 Terra',
    description: 'GPT-5.6 sibling — same flagship baseline as gpt-5.6-sol.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_6_TERRA,
  },
  {
    id: 'openai/gpt-5.6-luna',
    label: 'OpenAI — GPT-5.6 Luna',
    description: 'GPT-5.6 sibling — same flagship baseline as gpt-5.6-sol.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_6_LUNA,
  },
  {
    id: 'openai/gpt-5.5',
    label: 'OpenAI — GPT-5.5',
    description: 'Same flagship-tier framing as GPT-5: <scope_discipline> + <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_5,
  },
  {
    id: 'openai/gpt-5.4',
    label: 'OpenAI — GPT-5.4',
    description:
      'Adds <scope_discipline> to push back on adding components beyond what the user listed.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_4,
  },
  {
    id: 'openai/gpt-5.2',
    label: 'OpenAI — GPT-5.2',
    description: 'Older base-tier — <scope_discipline> + <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_2,
  },
  {
    id: 'openai/gpt-5.1',
    label: 'OpenAI — GPT-5.1',
    description:
      'Older base-tier — same framing as GPT-5.2: <scope_discipline> + <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_1,
  },
  {
    id: 'openai/gpt-5-mini',
    label: 'OpenAI — GPT-5-mini',
    description:
      'Mini tier of GPT-5 — needs all three: <fence_closing> + <scope_discipline> + <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_MINI,
  },
  {
    id: 'openai/gpt-5-nano',
    label: 'OpenAI — GPT-5-nano',
    description: 'Smallest tier of GPT-5 — same all-three framing as GPT-5.4-nano and GPT-5-mini.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_NANO,
  },
  {
    id: 'openai/gpt-5.4-mini',
    label: 'OpenAI — GPT-5.4-mini',
    description:
      'Adds <fence_closing> reminding the model to close ```mdma blocks before the next component.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_4_MINI,
  },
  {
    id: 'openai/gpt-5.4-nano',
    label: 'OpenAI — GPT-5.4-nano',
    description:
      'Smallest tier — combines <fence_closing> + <scope_discipline> for maximum guidance.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_5_4_NANO,
  },
  {
    id: 'openai/gpt-4.1',
    label: 'OpenAI — GPT-4.1',
    description: 'Non-reasoning flagship from the gpt-4.x family — adds <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_4_1,
  },
  {
    id: 'openai/gpt-4.1-mini',
    label: 'OpenAI — GPT-4.1-mini',
    description:
      'Mini tier of GPT-4.1 — same framing as GPT-5.4-mini: <fence_closing> + <select_options>.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_4_1_MINI,
  },
  {
    id: 'openai/gpt-4.1-nano',
    label: 'OpenAI — GPT-4.1-nano',
    description: 'Smallest tier of GPT-4.1 — all three framing blocks for maximum guidance.',
    prompt: MDMA_AUTHOR_PROMPT_GPT_4_1_NANO,
  },
  {
    id: 'x-ai/grok-4.3',
    label: 'xAI — Grok 4.3',
    description:
      'Minimal composition — scope_discipline + select_options only. Empirically, every additional framing block regresses Grok (see grok-4.3.ts docblock).',
    prompt: MDMA_AUTHOR_PROMPT_GROK_4_3,
  },
  {
    id: 'x-ai/grok-4.20',
    label: 'xAI — Grok 4.20',
    description:
      'Same minimal composition as Grok 4.3 — same family, no eval-driven reason to diverge yet.',
    prompt: MDMA_AUTHOR_PROMPT_GROK_4_20,
  },
  {
    id: 'x-ai/grok-4.5',
    label: 'xAI — Grok 4.5',
    description:
      'Minimal composition (scope_discipline + select_options). A hidden-reasoning model; its residual reasoning-token leak is handled at the API layer (reasoning.exclude), not the prompt.',
    prompt: MDMA_AUTHOR_PROMPT_GROK_4_5,
  },
  {
    id: 'anthropic/sonnet-5.5',
    label: 'Anthropic — Claude Sonnet 5.5',
    description:
      'Sonnet composition with the `thinking` component described as a plan summary — the shared wording ("AI reasoning") draws `reasoning_extraction` refusals from this model.',
    prompt: MDMA_AUTHOR_PROMPT_SONNET_5_5,
  },
  {
    id: 'anthropic/sonnet-5',
    label: 'Anthropic — Claude Sonnet 5',
    description: 'Same Anthropic-styled framing as Sonnet (<scope_discipline> + <fence_closing>).',
    prompt: MDMA_AUTHOR_PROMPT_SONNET_5,
  },
  {
    id: 'anthropic/opus-5.5',
    label: 'Anthropic — Claude Opus 5.5',
    description:
      'Flagship Opus — opus-4.8 framing (<scope_discipline>) with the `thinking` component described as a plan summary; the shared wording ("AI reasoning") draws `reasoning_extraction` refusals from this model.',
    prompt: MDMA_AUTHOR_PROMPT_OPUS_5_5,
  },
  {
    id: 'anthropic/opus-5',
    label: 'Anthropic — Claude Opus 5',
    description: 'Flagship Opus — same Anthropic-styled framing as opus-4.8 (<scope_discipline>).',
    prompt: MDMA_AUTHOR_PROMPT_OPUS_5,
  },
  {
    id: 'anthropic/haiku-5.5',
    label: 'Anthropic — Claude Haiku 5.5',
    description:
      'XML-tagged framing (<output_format>, <self_check>) as for Claude Haiku, with <scope_discipline>.',
    prompt: MDMA_AUTHOR_PROMPT_HAIKU_5_5,
  },
  {
    id: 'google/gemini-3.8-flash',
    label: 'Google — Gemini 3.8 Flash',
    description:
      'Flash tier — same Gemini-native composition as Gemini 3.5 Flash (all negative-constraint blocks plus <emit_component>).',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_8_FLASH,
  },
  {
    id: 'google/gemini-3.7-flash',
    label: 'Google — Gemini 3.7 Flash',
    description:
      'Flash tier — same Gemini-native composition as Gemini 3.5 Flash (all negative-constraint blocks plus <emit_component>).',
    prompt: MDMA_AUTHOR_PROMPT_GEMINI_3_7_FLASH,
  },
  {
    id: 'openai/gpt-6.1-sol',
    label: 'OpenAI — GPT-6.1 Sol',
    description:
      'GPT-6 sibling — proven gpt-5.6 flagship framing (<scope_discipline> + <component_types> + <single_interactive> + <select_options> + <custom_usage>).',
    prompt: MDMA_AUTHOR_PROMPT_GPT_6_1_SOL,
  },
  {
    id: 'openai/gpt-6-sol',
    label: 'OpenAI — GPT-6 Sol',
    description:
      'GPT-6 sibling — proven gpt-5.6 flagship framing (<scope_discipline> + <component_types> + <single_interactive> + <select_options> + <custom_usage>).',
    prompt: MDMA_AUTHOR_PROMPT_GPT_6_SOL,
  },
  {
    id: 'x-ai/grok-4.7',
    label: 'xAI — Grok 4.7',
    description: 'Minimal composition — scope_discipline + select_options only, as for Grok 4.5.',
    prompt: MDMA_AUTHOR_PROMPT_GROK_4_7,
  },
  {
    id: 'x-ai/grok-4.6',
    label: 'xAI — Grok 4.6',
    description: 'Minimal composition — scope_discipline + select_options only, as for Grok 4.5.',
    prompt: MDMA_AUTHOR_PROMPT_GROK_4_6,
  },
];

/** Look up a variant by id. Falls back to the default variant. */
export function getAuthorPromptVariant(id: string | undefined): AuthorPromptVariant {
  if (!id) return AUTHOR_PROMPT_VARIANTS[0];
  return AUTHOR_PROMPT_VARIANTS.find((v) => v.id === id) ?? AUTHOR_PROMPT_VARIANTS[0];
}
