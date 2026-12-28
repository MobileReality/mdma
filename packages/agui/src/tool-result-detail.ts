import type { AguiToolCallResultParams } from './types.js';

/**
 * Flatten a tool result to display text. AG-UI 1.x may deliver it as content parts; a non-text
 * part shows as its type (`[image]`), never its source, which can be base64 or a signed URL.
 */
export function toolResultDetail(content: AguiToolCallResultParams['event']['content']): string {
  if (typeof content === 'string') return content;
  return content.map((part) => part.text ?? `[${part.type}]`).join('\n');
}
