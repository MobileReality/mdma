import type {
  ValidatorOptions,
  ValidationResult,
  ValidationRuleContext,
  FixContext,
  ParsedBlock,
  ValidationRuleId,
} from './types.js';
import { extractMdmaBlocksFromMarkdown } from './extract-blocks.js';
import { getRulesExcluding } from './rules/index.js';
import { bindingResolutionRule } from './rules/binding-resolution.js';
import { FIX_REGISTRY, FIX_ORDER } from './fixes/index.js';
import { reconstructMarkdown } from './reserialize.js';
import { COMPONENT_TYPES, indexDataSources } from '@mobile-reality/mdma-spec';

const KNOWN_TYPES = new Set(COMPONENT_TYPES as readonly string[]);

/**
 * Detect YAML that looks like MDMA components but isn't inside ```mdma fences.
 * Looks for `type: <known-component>` patterns outside of fenced code blocks.
 */
function detectUnfencedComponents(markdown: string): Array<{ type: string; line: number }> {
  // Strip all fenced code blocks (any language) so we only scan prose
  const stripped = markdown.replace(/```[\s\S]*?```/g, (match) =>
    '\n'.repeat(match.split('\n').length - 1),
  );

  const results: Array<{ type: string; line: number }> = [];
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const typeMatch = lines[i].match(/^type:\s*(\S+)/);
    if (!typeMatch || !KNOWN_TYPES.has(typeMatch[1])) continue;

    // Look for a nearby `id:` line within ±3 lines to confirm it's an MDMA block
    let hasId = false;
    for (let j = Math.max(0, i - 3); j <= Math.min(lines.length - 1, i + 3); j++) {
      if (/^id:\s*\S+/.test(lines[j])) {
        hasId = true;
        break;
      }
    }
    if (!hasId) continue;

    results.push({ type: typeMatch[1], line: i + 1 });
  }
  return results;
}

/**
 * Detect HTML/XML-style component tags (e.g. `<thinking …/>`, `<think>`,
 * `<form>`) that AI models sometimes emit instead of ```mdma YAML blocks. These
 * are never valid MDMA; flagging them lets the fixer rewrite them as proper
 * fenced components. Tags inside fenced blocks are ignored.
 */
function detectHtmlComponentTags(markdown: string): Array<{ tag: string; line: number }> {
  const stripped = markdown.replace(/```[\s\S]*?```/g, (match) =>
    '\n'.repeat(match.split('\n').length - 1),
  );
  const tagNames = ['thinking', 'think', ...KNOWN_TYPES];
  // Opening tag for a known name, followed by whitespace, `/`, `>`, or EOL
  // (handles multi-line tags like `<thinking\n  id="…" …/>`).
  const re = new RegExp(`<(${tagNames.join('|')})(?=[\\s/>]|$)`, 'i');
  const results: Array<{ tag: string; line: number }> = [];
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (m) results.push({ tag: m[1].toLowerCase(), line: i + 1 });
  }
  return results;
}

function buildIdMap(blocks: ParsedBlock[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const block of blocks) {
    if (block.data && typeof block.data.id === 'string') {
      if (!map.has(block.data.id)) {
        map.set(block.data.id, block.index);
      }
    }
  }
  return map;
}

function normalizeOptions(options: ValidatorOptions): ValidatorOptions {
  const { dataSourceCatalog } = options;
  if (!Array.isArray(dataSourceCatalog)) return options;
  return { ...options, dataSourceCatalog: indexDataSources(dataSourceCatalog) };
}

export function validate(markdown: string, rawOptions: ValidatorOptions = {}): ValidationResult {
  const options = normalizeOptions(rawOptions);
  const { exclude = [], autoFix = true } = options;

  // 0. Detect MDMA-like YAML outside of fenced blocks
  const unfenced = detectUnfencedComponents(markdown);
  const preIssues = unfenced.map((u) => ({
    ruleId: 'yaml-correctness' as ValidationRuleId,
    severity: 'error' as const,
    message: `Found "type: ${u.type}" at line ${u.line} outside of a \`\`\`mdma fenced block — wrap it in \`\`\`mdma ... \`\`\``,
    componentId: null,
    blockIndex: -1,
    fixed: false,
  }));

  // 0b. Detect HTML/XML-style component tags (not valid MDMA). Own rule id
  // ('html-tags') so consumers can disable it via `exclude` without also
  // silencing real YAML errors.
  const htmlTags = exclude.includes('html-tags') ? [] : detectHtmlComponentTags(markdown);
  for (const t of htmlTags) {
    preIssues.push({
      ruleId: 'html-tags' as ValidationRuleId,
      severity: 'error' as const,
      message: `Found HTML-style \`<${t.tag}>\` tag at line ${t.line} — this is NOT valid MDMA. DELETE the entire \`<${t.tag} …>\` tag (including all its attributes and any closing tag) from the output. Do NOT keep it. If it carried reasoning, you may instead express that as a single \`\`\`mdma block with \`type: thinking\` — but the raw HTML tag must be gone.`,
      componentId: null,
      blockIndex: -1,
      fixed: false,
    });
  }

  // 1. Extract and parse all mdma blocks
  const blocks = extractMdmaBlocksFromMarkdown(markdown);

  // 2. Build ID map from successfully parsed blocks
  const idMap = buildIdMap(blocks);

  // 3. Run validation rules
  const context: ValidationRuleContext = {
    blocks,
    idMap,
    issues: [...preIssues],
    options,
  };
  const rules = getRulesExcluding(exclude);
  for (const rule of rules) {
    rule.validate(context);
  }

  // 4. Apply auto-fixes (if enabled)
  let fixCount = 0;
  if (autoFix) {
    const fixContext: FixContext = {
      blocks,
      idMap,
      issues: context.issues,
      options,
    };

    for (const ruleId of FIX_ORDER) {
      if (exclude.includes(ruleId as ValidationRuleId)) continue;
      const fix = FIX_REGISTRY[ruleId];
      if (fix) {
        fix(fixContext);
      }
    }

    fixCount = context.issues.filter((i) => i.fixed).length;

    // Rebuild idMap after fixes
    fixContext.idMap = buildIdMap(blocks);

    // Fixes rename IDs and repair bindings, so report what is still unresolved in the output
    if (!exclude.includes('binding-resolution')) {
      context.issues = context.issues.filter((i) => i.ruleId !== 'binding-resolution');
      context.idMap = fixContext.idMap;
      bindingResolutionRule.validate(context);
    }
  }

  // 5. Reconstruct output markdown
  const output = autoFix ? reconstructMarkdown(markdown, blocks) : markdown;

  // 6. Build result
  const unfixedIssues = context.issues.filter((i) => !i.fixed);
  const errors = unfixedIssues.filter((i) => i.severity === 'error').length;
  const warnings = unfixedIssues.filter((i) => i.severity === 'warning').length;
  const infos = unfixedIssues.filter((i) => i.severity === 'info').length;

  return {
    ok: errors === 0,
    issues: context.issues,
    output,
    fixCount,
    summary: { errors, warnings, infos },
  };
}
