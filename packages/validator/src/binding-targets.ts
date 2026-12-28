import { extractBindings } from '@mobile-reality/mdma-parser';
import { COMPONENT_TYPES } from '@mobile-reality/mdma-spec';
import { extractMdmaBlocksFromMarkdown } from './extract-blocks.js';
import type { ParsedBlock, ValidatorOptions } from './types.js';

export interface BindingTargets {
  /** Component ID to its form field or table column names; null when they are not known. */
  components: Map<string, Set<string> | null>;
  /** Names the runtime also stores at the top level, such as form fields and task IDs. */
  names: Set<string>;
  /** Full paths declared by a `bind` property. */
  boundPaths: Set<string>;
  /** Whether `components` holds every component the conversation has shown. */
  allComponentsKnown: boolean;
  /** Whether `names` holds every top-level name the conversation can set. */
  allNamesKnown: boolean;
}

const BUILT_IN_TYPES = new Set<unknown>(COMPONENT_TYPES);
const BIND_FIELD_REGEX = /^(fields|items)\[\d+\]\.bind$/;

const NAME_SOURCES: Record<string, { list: string; key: string }> = {
  form: { list: 'fields', key: 'name' },
  tasklist: { list: 'items', key: 'id' },
  table: { list: 'columns', key: 'key' },
};

/** Types whose names the runtime also stores at the top level, for `{{field_name}}`. */
const STORED_BY_NAME = new Set(['form', 'tasklist']);

/** Fields the renderers set on a component without the document naming them. */
const RENDERER_FIELDS: Record<string, string> = { callout: 'dismissed', thinking: 'collapsed' };

export function isBindDeclaration(field: string): boolean {
  return BIND_FIELD_REGEX.test(field);
}

export function collectBindingTargets(
  blocks: ParsedBlock[],
  options: ValidatorOptions,
): BindingTargets {
  const { priorMessages, priorComponentIds } = options;
  const targets: BindingTargets = {
    components: new Map(),
    names: new Set(),
    boundPaths: new Set(),
    allComponentsKnown: priorMessages !== undefined || priorComponentIds !== undefined,
    allNamesKnown: priorMessages !== undefined || priorComponentIds?.length === 0,
  };

  for (const block of blocks) addBlock(targets, block);
  for (const message of priorMessages ?? []) {
    for (const block of extractMdmaBlocksFromMarkdown(message)) addBlock(targets, block);
  }
  for (const id of priorComponentIds ?? []) {
    if (!targets.components.has(id)) targets.components.set(id, null);
  }

  return targets;
}

function addBlock(targets: BindingTargets, block: ParsedBlock): void {
  const { data } = block;
  if (data === null) {
    if (block.parseError) {
      targets.allComponentsKnown = false;
      targets.allNamesKnown = false;
    }
    return;
  }

  if (!BUILT_IN_TYPES.has(data.type)) targets.allNamesKnown = false;

  const type = String(data.type);
  const source = NAME_SOURCES[type];
  const declaredNames = source ? readNames(data[source.list], source.key) : null;

  if (STORED_BY_NAME.has(type)) {
    if (declaredNames) for (const name of declaredNames) targets.names.add(name);
    else targets.allNamesKnown = false;
  }

  const rendererField = RENDERER_FIELDS[type];
  if (rendererField) targets.names.add(rendererField);

  for (const binding of extractBindings('', data)) {
    if (!isBindDeclaration(binding.field)) continue;
    targets.boundPaths.add(binding.path);
    targets.names.add(binding.path.split('.')[0]);
  }

  if (typeof data.id === 'string') {
    addComponent(targets, data.id, type === 'tasklist' ? null : declaredNames);
  }
}

function addComponent(targets: BindingTargets, id: string, names: Set<string> | null): void {
  const existing = targets.components.get(id);
  const merged = existing && names ? new Set([...existing, ...names]) : names;
  targets.components.set(id, existing === null ? null : merged);
}

/** Null when the list is missing, empty, or has an entry without a usable name. */
function readNames(entries: unknown, key: string): Set<string> | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const names = new Set<string>();
  for (const entry of entries) {
    const name = (entry as Record<string, unknown> | null)?.[key];
    if (typeof name !== 'string') return null;
    names.add(name);
  }
  return names;
}
