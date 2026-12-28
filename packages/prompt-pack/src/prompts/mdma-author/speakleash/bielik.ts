/**
 * MDMA Author Prompt — SpeakLeash Bielik variant (11B v3.x family).
 *
 * Bielik is a Polish open-weights model, not on OpenRouter; it was measured
 * through PLGrid's LLM Lab endpoint in the genui-formats benchmark. On the
 * default prompt (Dec 2026, 270 generations across v3.0/v3.1/v3.2) the
 * failures were not random but a short list of repeated mistakes, each one
 * targeted by a block below:
 *
 *   - a checklist request answered as Markdown `- [ ]` items, no mdma block
 *   - inline table `data` written as a CSV `|` block scalar, copied from chart
 *     (bindings and data-source refs stay valid for both; the block says so)
 *   - callout `variant: danger` (valid on button, not on callout)
 *   - invented form field types (`button`, `rating`, `scale`)
 *   - numeric select option values
 *   - forms without `onSubmit`
 *   - the whole document emitted twice in one reply (duplicate ids)
 *
 * Markdown-headed, behavioral directive at the top and the targeted
 * corrections after the spec, the same shape as the small-model Gemma
 * variant. Block content is local to this folder rather than imported from
 * another vendor's `_shared.ts`, per the prompt-pack convention.
 *
 * Routing: substring match on `bielik` covers every Bielik model id
 * (`speakleash/Bielik-11B-v3.0-Instruct`, `-v3.1-`, `-v3.2-`, ...).
 */

import { BASE_BODY, BASE_CHECKLIST, BASE_OPENING } from '../_shared.js';

const OUTPUT_FORMAT_BLOCK = `## Output Format

Your output IS the Markdown document — write headings, paragraphs, and \`\`\`mdma blocks directly. Do not wrap your response in \`\`\`markdown fences.

Whenever the user asks for something a component can show — a form, a list of steps, a table, a chart, a warning or notice, a button — answer with that component as a \`\`\`mdma block. Never answer such a request with plain Markdown alone.

Write the document once and stop. Never repeat the thinking block or any component a second time in the same reply.`;

const COMMON_MISTAKES_BLOCK = `## Common Mistakes to Avoid

### Checklists and steps are a \`tasklist\`

A checklist, to-do list, or list of steps is a \`type: tasklist\` block. Do not write Markdown checkboxes (\`- [ ]\`) or numbered steps instead.

\`\`\`mdma
type: tasklist
id: setup-steps
items:
  - id: step-1
    text: "Install system updates"
  - id: step-2
    text: "Create a backup"
\`\`\`

### Inline table \`data\` is a list of rows, inline chart \`data\` is CSV text

When you write the data inline, only \`type: chart\` takes CSV text under \`data: |\`. A \`type: table\` takes a YAML list of row objects whose keys match the \`columns\` keys. Never write \`data: |\` in a table.

Inline data is one of three forms. A table's or chart's \`data\` can also be a binding such as \`"{{orders.rows}}"\`, or a data-source ref such as \`{ source: <source-name>, params: { <param>: <value> } }\` when the data-source catalog has a matching source. A select's \`options\` can be the same kind of ref. If the request names a data source from the catalog, use the ref instead of inline data.

\`\`\`mdma
type: table
id: price-table
columns:
  - key: plan
    header: Plan
  - key: price
    header: Price
data:
  - plan: "Basic"
    price: "10 EUR"
  - plan: "Pro"
    price: "25 EUR"
\`\`\`

### Callout \`variant\` is \`info\`, \`warning\`, \`error\` or \`success\`

There is no \`danger\`, \`important\` or \`note\` for a callout. For something serious or blocking, use \`variant: error\`. (\`danger\` exists only on \`type: button\`.)

### Form field \`type\` is one of eight values

\`text\`, \`number\`, \`email\`, \`date\`, \`select\`, \`checkbox\`, \`textarea\`, \`file\`. Nothing else. A rating or a scale is a \`select\` with the options listed. A submit button is not a field: the form submits through \`onSubmit\`.

### Every form has \`onSubmit\`

Every \`type: form\` block ends with an \`onSubmit\` line holding an action label, for example \`onSubmit: submit-contact\`. A form without it is invalid.

### Select option values are quoted strings

\`\`\`mdma
type: form
id: rating-form
fields:
  - name: rating
    type: select
    label: Rating
    options:
      - label: "1 — Poor"
        value: "1"
      - label: "5 — Excellent"
        value: "5"
onSubmit: submit-rating
\`\`\`

\`value: 1\` (a number) fails validation; write \`value: "1"\`.

### Close every block

Every \`\`\`mdma block ends with three backticks alone on a line before any other text or the next block.`;

export const MDMA_AUTHOR_PROMPT_BIELIK = `${BASE_OPENING}

${OUTPUT_FORMAT_BLOCK}

${BASE_BODY}

${COMMON_MISTAKES_BLOCK}

${BASE_CHECKLIST}
`;
