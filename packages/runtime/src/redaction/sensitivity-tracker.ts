import type { MdmaBlock, StoreAction } from '@mobile-reality/mdma-spec';
import type { ComponentState } from '../attachable/registry.js';
import { hashValue } from './hash.js';

/** Shorter values match only as whole words: as part of a word they would match almost anything. */
const MIN_EMBEDDED_LENGTH = 4;

const ALPHANUMERIC = /[\p{L}\p{N}]/u;

/** Names and references of core components. Everything else in a sensitive component is content. */
const STRUCTURE: Record<string, { keys?: string[]; list?: string; entryKeys?: string[] }> = {
  form: { list: 'fields', entryKeys: ['name', 'type'] },
  table: { list: 'columns', entryKeys: ['key'] },
  tasklist: { list: 'items', entryKeys: ['id'] },
  custom: { keys: ['name', 'actions'] },
  webhook: { keys: ['method', 'trigger'] },
  button: { keys: ['variant'] },
  callout: { keys: ['variant'] },
  chart: { keys: ['variant'] },
};

/** Who approved is the point of the audit entry, so it is not treated as sensitive content. */
const APPROVER_KEYS = new Set(['approvedBy', 'deniedBy']);

/**
 * Redacts what handlers dispatch. A handler can copy a sensitive value under any key and dispatch
 * it long after the field changed or its component left the document, so everything ever marked
 * sensitive stays tracked.
 */
export class SensitivityTracker {
  private readonly components = new Set<string>();
  private readonly fields = new Set<string>();
  /** Fields a handler copied a sensitive value into, as `copyKey`. */
  private readonly copies = new Set<string>();
  private readonly values = new Set<string>();
  /** What to look for inside other text: each value as typed, JSON-escaped and URL-encoded. */
  private readonly fragments = new Set<string>();
  /** The same for values too short to be looked for inside a word. */
  private readonly words = new Set<string>();

  trackComponent(component: MdmaBlock['component']): void {
    if (component.sensitive) this.components.add(component.id);
    if (component.type === 'form') {
      for (const field of component.fields) {
        if (!field.sensitive) continue;
        this.fields.add(field.name);
        this.collect([field.options, field.defaultValue], true);
      }
    } else if (component.type === 'table') {
      for (const column of component.columns) {
        if (column.sensitive) this.fields.add(column.key);
      }
    }
    if (component.sensitive) this.collectContent(component);
    else this.collect(component, false);
  }

  /** Must run before handlers see the action. */
  trackAction(action: StoreAction): void {
    const wholeComponent = this.components.has(action.componentId);
    switch (action.type) {
      case 'FIELD_CHANGED':
        this.collect(action.value, wholeComponent || this.isSensitiveField(action));
        break;
      case 'ACTION_TRIGGERED':
        this.collect(action.payload, wholeComponent);
        break;
      case 'INTEGRATION_CALLED':
        this.collect(action.result, wholeComponent);
        break;
      case 'APPROVAL_DENIED':
        this.collect(action.reason, wholeComponent);
        break;
    }
  }

  /** `field` is set when the rows are the options of a form field. */
  trackRows(componentId: string, field: string | undefined, rows: unknown[]): void {
    const isSensitive = field !== undefined && this.fields.has(field);
    this.collect(rows, isSensitive || this.components.has(componentId));
  }

  trackValues(state: ComponentState): void {
    const wholeComponent = this.components.has(state.id);
    for (const [field, value] of Object.entries(state.values)) {
      if (state.type === 'approval-gate' && APPROVER_KEYS.has(field)) continue;
      this.collect(value, wholeComponent || this.fields.has(field));
    }
  }

  /** From then on the field is redacted for host actions too: the user may edit the copy. */
  markCopy(componentId: string, field: string, value: unknown): void {
    if (this.contains(value)) this.copies.add(copyKey(componentId, field));
  }

  isCopy(componentId: string, field: string | undefined): boolean {
    return field !== undefined && this.copies.has(copyKey(componentId, field));
  }

  isSensitiveComponent(componentId: string): boolean {
    return this.components.has(componentId);
  }

  redact(
    payload: Record<string, unknown>,
    componentId: string,
    changedField?: string,
  ): { payload: Record<string, unknown>; redacted: boolean } {
    const wholeComponent = this.components.has(componentId);
    const valueIsSensitive =
      changedField !== undefined && this.isSensitiveField({ componentId, field: changedField });
    const result: Record<string, unknown> = {};
    let redacted = false;

    for (const [key, value] of Object.entries(payload)) {
      if (value === undefined) continue;
      const hashed =
        wholeComponent || this.fields.has(key) || (key === 'value' && valueIsSensitive);
      result[key] = hashed ? hashValue(value) : this.redactValue(value);
      if (result[key] !== value) redacted = true;
    }
    return { payload: result, redacted };
  }

  /** Returns `value` itself when nothing in it is sensitive. */
  redactValue<T>(value: T): T;
  redactValue(value: unknown): unknown {
    if (Array.isArray(value)) {
      const items = value.map((item) => this.redactValue(item));
      return items.some((item, index) => item !== value[index]) ? items : value;
    }
    if (typeof value === 'object' && value !== null) {
      const result: Record<string, unknown> = {};
      let changed = false;
      for (const [key, item] of Object.entries(value)) {
        const safeKey = this.isSensitiveText(key) ? hashValue(key) : key;
        const safeItem =
          this.fields.has(key) && item !== undefined ? hashValue(item) : this.redactValue(item);
        result[safeKey] = safeItem;
        if (safeKey !== key || safeItem !== item) changed = true;
      }
      return changed ? result : value;
    }
    if (typeof value === 'string' || typeof value === 'number') {
      return this.isSensitiveText(String(value)) ? hashValue(value) : value;
    }
    return value;
  }

  private contains(value: unknown, seen = new Set<unknown>()): boolean {
    // a counter or a page number equals a short sensitive number by chance
    if (typeof value === 'number' && String(value).length < MIN_EMBEDDED_LENGTH) return false;
    const texts = textsOf(value);
    if (texts) return texts.some((text) => this.isSensitiveText(text));
    if (typeof value !== 'object' || value === null || seen.has(value)) return false;
    seen.add(value);
    return Object.entries(value).some(
      ([key, item]) => this.fields.has(key) || this.contains(item, seen),
    );
  }

  private isSensitiveText(text: string): boolean {
    const candidate = text.trim().toLowerCase();
    if (this.values.has(candidate)) return true;
    for (const word of this.words) {
      if (includesWord(candidate, word)) return true;
    }
    for (const fragment of this.fragments) {
      if (candidate.includes(fragment)) return true;
    }
    return false;
  }

  private isSensitiveField({
    componentId,
    field,
  }: { componentId: string; field: string }): boolean {
    return this.fields.has(field) || this.isCopy(componentId, field);
  }

  private addValue(text: string): void {
    const value = text.toLowerCase();
    if (this.values.has(value)) return;
    this.values.add(value);
    const target = text.length < MIN_EMBEDDED_LENGTH ? this.words : this.fragments;
    for (const variant of [text, JSON.stringify(text).slice(1, -1), ...urlEncodings(text)]) {
      target.add(variant.toLowerCase());
    }
  }

  private collectContent(component: MdmaBlock['component']): void {
    const { keys = [], list, entryKeys = [] } = STRUCTURE[component.type] ?? {};
    for (const [key, value] of Object.entries(component)) {
      const isActionId = /^on[A-Z]/.test(key);
      if (key === 'id' || key === 'type' || isActionId || keys.includes(key)) continue;
      if (key !== list || !Array.isArray(value)) {
        this.collect(value, true);
        continue;
      }
      for (const entry of value) {
        for (const [entryKey, item] of Object.entries(entry)) {
          if (!entryKeys.includes(entryKey)) this.collect(item, true);
        }
      }
    }
  }

  /** Collects every text in `value` when `sensitive`, otherwise only what sits under a sensitive key. */
  private collect(
    value: unknown,
    sensitive: boolean,
    seen = { sensitive: new Set<unknown>(), other: new Set<unknown>() },
  ): void {
    const texts = textsOf(value);
    if (texts) {
      for (const text of texts) {
        if (sensitive && text.trim()) this.addValue(text.trim());
      }
      return;
    }
    const visited = sensitive ? seen.sensitive : seen.other;
    if (typeof value !== 'object' || value === null || visited.has(value)) return;
    visited.add(value);
    for (const [key, item] of Object.entries(value)) {
      this.collect(item, sensitive || this.fields.has(key), seen);
    }
  }
}

/** The readable texts of a leaf value; undefined for objects and lists, which hold leaves. */
function textsOf(value: unknown): string[] | undefined {
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (typeof File !== 'undefined' && value instanceof File) return [value.name];
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return [];
    const iso = value.toISOString();
    return [iso, iso.slice(0, 10)];
  }
  return undefined;
}

function includesWord(text: string, word: string): boolean {
  const isInsideWord = (edge: string, neighbour: string) =>
    ALPHANUMERIC.test(edge) && ALPHANUMERIC.test(neighbour);
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    const end = at + word.length;
    const startsInside = isInsideWord(word.charAt(0), text.charAt(at - 1));
    const endsInside = isInsideWord(word.charAt(word.length - 1), text.charAt(end));
    if (!startsInside && !endsInside) return true;
  }
  return false;
}

function copyKey(componentId: string, field: string): string {
  return JSON.stringify([componentId, field]);
}

function urlEncodings(text: string): string[] {
  try {
    const component = encodeURIComponent(text);
    return [component, component.replaceAll('%20', '+'), encodeURI(text)];
  } catch {
    // a lone surrogate cannot be encoded, so it cannot end up in a URL either
    return [];
  }
}
