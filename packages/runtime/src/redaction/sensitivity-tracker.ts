import type { MdmaBlock, StoreAction } from '@mobile-reality/mdma-spec';
import type { ComponentState } from '../attachable/registry.js';
import { hashValue } from './hash.js';

/** Shorter values match only as a whole: inside other text they would match almost anything. */
const MIN_EMBEDDED_LENGTH = 4;

/** Where a component definition carries user or business data rather than structure. */
const CONTENT_KEYS = ['data', 'props', 'content', 'body', 'headers', 'url'];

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
  private readonly values = new Set<string>();

  trackComponent(component: MdmaBlock['component']): void {
    if (component.sensitive) this.components.add(component.id);
    if (component.type === 'form') {
      for (const field of component.fields) {
        if (field.sensitive) this.fields.add(field.name);
      }
    } else if (component.type === 'table') {
      for (const column of component.columns) {
        if (column.sensitive) this.fields.add(column.key);
      }
    }
    for (const [key, content] of Object.entries(component)) {
      if (CONTENT_KEYS.includes(key)) this.collect(content, component.sensitive);
    }
  }

  /** Must run before handlers see the action. */
  trackAction(action: StoreAction): void {
    const wholeComponent = this.components.has(action.componentId);
    switch (action.type) {
      case 'FIELD_CHANGED':
        this.collect(action.value, wholeComponent || this.fields.has(action.field));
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

  trackRows(componentId: string, rows: unknown[]): void {
    this.collect(rows, this.components.has(componentId));
  }

  trackValues(state: ComponentState): void {
    const wholeComponent = this.components.has(state.id);
    for (const [field, value] of Object.entries(state.values)) {
      if (state.type === 'approval-gate' && APPROVER_KEYS.has(field)) continue;
      this.collect(value, wholeComponent || this.fields.has(field));
    }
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
    const valueIsSensitive = changedField !== undefined && this.fields.has(changedField);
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

  private isSensitiveText(text: string): boolean {
    if (this.values.has(text.trim())) return true;
    for (const value of this.values) {
      if (value.length >= MIN_EMBEDDED_LENGTH && text.includes(value)) return true;
    }
    return false;
  }

  /** Collects every text in `value` when `sensitive`, otherwise only what sits under a sensitive key. */
  private collect(
    value: unknown,
    sensitive: boolean,
    seen = { sensitive: new Set<unknown>(), other: new Set<unknown>() },
  ): void {
    if (typeof value === 'string' || typeof value === 'number') {
      const text = String(value).trim();
      if (sensitive && text) this.values.add(text);
      return;
    }
    const visited = sensitive ? seen.sensitive : seen.other;
    if (typeof value !== 'object' || value === null || visited.has(value)) return;
    visited.add(value);
    if (typeof File !== 'undefined' && value instanceof File) {
      this.collect(value.name, sensitive);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      this.collect(item, sensitive || this.fields.has(key), seen);
    }
  }
}
