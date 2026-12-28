import {
  isDataSourceRef,
  type MdmaRoot,
  type MdmaBlock,
  type StoreAction,
  type EventType,
} from '@mobile-reality/mdma-spec';
import { createEventBus, type TypedEventBus } from './event-bus.js';
import { createEventLog, type AppendOnlyEventLog } from './event-log.js';
import { resolveValue } from './binding-resolver.js';
import { isSameData } from './same-data.js';
import { serializeFiles } from './serialize-files.js';
import { redactPayload, type RedactionContext } from '../redaction/redactor.js';
import { PolicyEngine, createDefaultPolicy } from '../policy/policy-engine.js';
import { findPolicyViolation, type PolicyViolation } from '../policy/policy-violation.js';
import type { AttachableRegistry, ComponentState } from '../attachable/registry.js';
import {
  HandlerRunner,
  type HandlerChain,
  type HandlerErrorInfo,
} from '../attachable/handler-runner.js';
import { SensitivityTracker } from '../redaction/sensitivity-tracker.js';
import {
  DataSourceManager,
  type DataSourceInput,
  toDataSourceMap,
  type DataSlotState,
  type DataSort,
} from './data-source-manager.js';

export interface DocumentState {
  bindings: Record<string, unknown>;
  components: Map<string, ComponentState>;
}

export interface DocumentStoreOptions {
  sessionId?: string;
  documentId?: string;
  environment?: string;
  /**
   * Enforced by the store: a side effect it denies is not applied, only logged as
   * `policy_violation`. Without it, `createDefaultPolicy()` is available through
   * `getPolicyEngine()` and to handlers, but the store itself blocks nothing.
   */
  policy?: import('@mobile-reality/mdma-spec').Policy;
  /** Called for every action the `policy` denied, including those dispatched by handlers. */
  onPolicyViolation?: (violation: PolicyViolation) => void;
  /** Handlers whose `initialize`, `onAction` and `onStateChange` run for matching components. */
  registry?: AttachableRegistry;
  /**
   * Called when a handler hook throws or rejects; the store update it reacted to is kept. Without
   * it, the failure is written to `console.error` without the error message, which may quote
   * sensitive values.
   */
  onHandlerError?: (info: HandlerErrorInfo) => void;
  /**
   * Seed component values when the store is created (e.g. restoring a persisted conversation
   * fetched from a backend). Keyed by component id → its `values` map, mirroring the shape under
   * each entry of `getState().components`. Overlays onto AST defaults without emitting audit
   * events, and is applied only to freshly-created components, so it never clobbers in-flight
   * edits during streaming re-parses.
   */
  initialState?: Record<string, Record<string, unknown>>;
  dataSources?: DataSourceInput;
}

export interface DocumentStore {
  getState(): Readonly<DocumentState>;
  getBindings(): Readonly<Record<string, unknown>>;
  getComponentState(id: string): ComponentState | undefined;
  resolveBinding(expr: string): unknown;
  dispatch(action: StoreAction): void;
  /** Tells whether the `policy` option denies `action`, without dispatching or logging it. */
  checkPolicy(action: StoreAction): PolicyViolation | undefined;
  subscribe(listener: (state: DocumentState) => void): () => void;
  getEventLog(): AppendOnlyEventLog;
  getEventBus(): TypedEventBus;
  getPolicyEngine(): PolicyEngine;
  /** Incrementally update the store from a new AST — adds new components,
   *  removes deleted ones, and preserves existing component state (values, touched, etc.). */
  updateAst(ast: MdmaRoot): void;
  getDataState(key: string): DataSlotState | undefined;
  setDataPage(key: string, page: number): void;
  setDataSort(key: string, sort: DataSort | undefined): void;
  setDataFilter(key: string, filter: string | undefined): void;
  retryData(key: string): void;
  resolveAllData(): Promise<void>;
  dispose(): void;
}

export function createDocumentStore(
  ast: MdmaRoot,
  options: DocumentStoreOptions = {},
): DocumentStore {
  const sessionId = options.sessionId ?? crypto.randomUUID();
  const documentId = options.documentId ?? `doc-${Date.now()}`;
  const environment = options.environment ?? 'preview';
  const policy = new PolicyEngine(options.policy ?? createDefaultPolicy(), environment);
  const eventBus = createEventBus();
  const eventLog = createEventLog({ sessionId, documentId });

  const state: DocumentState = {
    bindings: {},
    components: new Map(),
  };

  const initialState = options.initialState;

  /**
   * Flat bindings that restore nothing but a handler's own initial value. A saved snapshot holds
   * those for every component, and e.g. the `status` of a gate must not hide a form's `status`.
   */
  const placeholderBindings = new Set<string>();

  const listeners = new Set<(state: DocumentState) => void>();

  let disposed = false;
  const optionSlots = new Map<
    string,
    { componentId: string; field: string; searchable: boolean }
  >();

  function notify() {
    if (disposed) return;
    for (const listener of listeners) {
      listener(state);
    }
  }

  const dataManager = new DataSourceManager({
    dataSources: toDataSourceMap(options.dataSources),
    onChange: notify,
    onResolved: (key, rows, meta) => {
      if (handlers) {
        const slot = optionSlots.get(key);
        sensitivity.trackRows(slot?.componentId ?? key, slot?.field, rows);
      }
      clearStaleOptionValue(key, rows, meta);
    },
    onLog: ({ key, eventType, payload }) => {
      if (disposed) return;
      eventLog.append({ eventType, componentId: key, payload, redacted: false });
    },
  });

  function optionsRef(options: unknown) {
    if (isDataSourceRef(options)) return options;
    if (typeof options === 'string' && dataManager.hasSource(options)) {
      return { source: options };
    }
    return undefined;
  }

  function syncComponentDataSlots(comp: MdmaBlock['component']) {
    const live = new Set<string>();
    if (comp.type === 'table') {
      if (isDataSourceRef(comp.data)) {
        live.add(comp.id);
        dataManager.sync(comp.id, comp.data, state.bindings, { pageSize: comp.pageSize });
      }
    } else if (comp.type === 'chart') {
      if (isDataSourceRef(comp.data)) {
        live.add(comp.id);
        dataManager.sync(comp.id, comp.data, state.bindings);
      }
    } else if (comp.type === 'form') {
      for (const field of comp.fields) {
        const key = `${comp.id}.${field.name}`;
        const ref = optionsRef(field.options);
        if (ref) {
          live.add(key);
          const searchable = field.searchable === true;
          const wasSearchable = optionSlots.get(key)?.searchable === true;
          optionSlots.set(key, { componentId: comp.id, field: field.name, searchable });
          dataManager.sync(key, ref, state.bindings);
          if (wasSearchable && !searchable && dataManager.getState(key)?.filter) {
            dataManager.setFilter(key, undefined);
          }
        }
      }
    }
    for (const key of dataManager.keys()) {
      if ((key === comp.id || key.startsWith(`${comp.id}.`)) && !live.has(key)) {
        dataManager.unregister(key);
        optionSlots.delete(key);
      }
    }
  }

  function clearStaleOptionValue(key: string, rows: unknown[], meta: { paramsChanged: boolean }) {
    const slot = optionSlots.get(key);
    // a searchable select's rows are search results: only new params can make its value stale
    if (!slot || (slot.searchable && !meta.paramsChanged)) return;
    const comp = state.components.get(slot.componentId);
    const current = comp?.values[slot.field];
    if (!comp || current === undefined || current === null || current === '') return;
    const stillOffered = rows.some(
      (row) => String((row as { value?: unknown } | null)?.value) === String(current),
    );
    if (stillOffered) return;
    const { [slot.field]: _dropped, ...remaining } = comp.values;
    comp.values = remaining;
    const nested = state.bindings[slot.componentId];
    if (typeof nested === 'object' && nested !== null) {
      delete (nested as Record<string, unknown>)[slot.field];
    }
    if (state.bindings[slot.field] === current) delete state.bindings[slot.field];
    dataManager.onBindingsChanged(state.bindings);
    handlers?.stateChanged(comp);
  }

  function unregisterComponentDataSlots(id: string) {
    for (const key of dataManager.keys()) {
      if (key === id || key.startsWith(`${id}.`)) {
        dataManager.unregister(key);
        optionSlots.delete(key);
      }
    }
  }

  /**
   * Overlay hydrated values (e.g. restored from a persisted conversation) onto a freshly-built
   * component, seeding both its `values` and the matching bindings the same way a `FIELD_CHANGED`
   * would — but without emitting an audit event or marking the component `touched`.
   */
  function applyInitialState(
    compState: ComponentState,
    handlerValues: Record<string, unknown> = {},
  ) {
    const hydrated = initialState?.[compState.id];
    if (!hydrated) return;
    if (!state.bindings[compState.id] || typeof state.bindings[compState.id] !== 'object') {
      state.bindings[compState.id] = {};
    }
    const nested = state.bindings[compState.id] as Record<string, unknown>;
    for (const [key, value] of Object.entries(hydrated)) {
      compState.values[key] = value;
      nested[key] = value;
      // Flat binding is legacy back-compat; don't clobber a name another component already claimed.
      if (key in state.bindings && !placeholderBindings.has(key)) continue;
      const isPlaceholder = key in handlerValues && isSameData(handlerValues[key], value);
      if (isPlaceholder && key in state.bindings) continue;
      state.bindings[key] = value;
      if (isPlaceholder) placeholderBindings.add(key);
      else placeholderBindings.delete(key);
    }
  }

  // Build redaction context from AST
  const redactionCtx: RedactionContext = {
    sensitiveComponents: new Set<string>(),
    sensitiveFields: new Set<string>(),
  };

  const sensitivity = new SensitivityTracker();
  const handlers = options.registry
    ? new HandlerRunner({
        registry: options.registry,
        policy: { enforce: (action) => policy.enforce(action) },
        getState: () => state.bindings,
        resolveBinding: (expr) => resolveValue(expr, state.bindings),
        dispatch: applyAction,
        onError: options.onHandlerError,
      })
    : undefined;

  function buildComponents(build: () => void) {
    const run = () => dataManager.runBatch(state.bindings, build);
    if (handlers) handlers.runInitialization(run);
    else run();
  }

  function addComponent(comp: MdmaBlock['component'], base: ComponentState) {
    const compState = handlers ? handlers.initialize(comp, base) : base;
    const handlerValues = Object.fromEntries(
      Object.entries(compState.values).filter(([key]) => !(key in base.values)),
    );
    applyInitialState(compState, handlerValues);
    state.components.set(comp.id, compState);
    trackForHandlers(comp, compState);
    for (const [field, value] of Object.entries(handlerValues)) {
      sensitivity.markCopy(comp.id, field, value);
    }
    syncComponentDataSlots(comp);
  }

  function trackForHandlers(comp: MdmaBlock['component'], compState: ComponentState) {
    if (!handlers) return;
    handlers.attach(comp);
    sensitivity.trackComponent(comp);
    sensitivity.trackValues(compState);
  }

  // Initialize components from AST
  buildComponents(() => {
    for (const child of ast.children) {
      if (isMdmaBlock(child)) {
        const comp = child.component;
        const compState: ComponentState = {
          id: comp.id,
          type: comp.type,
          values: {},
          errors: [],
          touched: false,
          visible: resolveValue(comp.visible, state.bindings) !== false,
          disabled: resolveValue(comp.disabled, state.bindings) === true,
        };

        if (comp.sensitive) {
          redactionCtx.sensitiveComponents.add(comp.id);
        }

        // Extract sensitive fields from form components
        if (comp.type === 'form') {
          for (const field of comp.fields) {
            if (field.sensitive) {
              redactionCtx.sensitiveFields.add(field.name);
            }
            if (field.defaultValue !== undefined) {
              compState.values[field.name] = field.defaultValue;
              state.bindings[field.name] = field.defaultValue;
              placeholderBindings.delete(field.name);
              if (!state.bindings[comp.id] || typeof state.bindings[comp.id] !== 'object') {
                state.bindings[comp.id] = {};
              }
              (state.bindings[comp.id] as Record<string, unknown>)[field.name] = field.defaultValue;
            }
          }
        }

        addComponent(comp, compState);
      }
    }
  });

  function checkPolicy(action: StoreAction): PolicyViolation | undefined {
    return options.policy && findPolicyViolation(policy, action);
  }

  function logAction(action: StoreAction, chain?: HandlerChain, violation?: PolicyViolation) {
    const eventTypeMap: Record<StoreAction['type'], EventType> = {
      FIELD_CHANGED: 'field_changed',
      ACTION_TRIGGERED: 'action_triggered',
      COMPONENT_RENDERED: 'component_rendered',
      APPROVAL_GRANTED: 'approval_granted',
      APPROVAL_DENIED: 'approval_denied',
      INTEGRATION_CALLED: 'integration_called',
    };

    const eventType = violation ? 'policy_violation' : eventTypeMap[action.type];
    const payload = violation ? violationPayload(violation) : actionPayload(action);

    // `redactPayload` throws for a sensitive component, so its handlers could never run
    const changedField = action.type === 'FIELD_CHANGED' ? action.field : undefined;
    const isStrict =
      chain?.byHandler ||
      sensitivity.isSensitiveComponent(action.componentId) ||
      sensitivity.isCopy(action.componentId, changedField);
    if (handlers && isStrict) {
      const isKnown = state.components.has(action.componentId);
      eventLog.append({
        eventType,
        componentId: isKnown ? action.componentId : sensitivity.redactValue(action.componentId),
        ...sensitivity.redact(payload, action.componentId, changedField),
        actor: handlerActor(action, chain),
      });
      return;
    }

    // For FIELD_CHANGED, check if the field itself is sensitive
    let effectiveCtx = redactionCtx;
    if (action.type === 'FIELD_CHANGED' && redactionCtx.sensitiveFields.has(action.field)) {
      effectiveCtx = {
        ...redactionCtx,
        sensitiveFields: new Set([...redactionCtx.sensitiveFields, 'value']),
      };
    }

    const { payload: redacted, redacted: wasRedacted } = redactPayload(
      payload,
      action.componentId,
      effectiveCtx,
    );

    eventLog.append({
      eventType,
      componentId: action.componentId,
      payload: redacted,
      redacted: wasRedacted,
      actor:
        'actor' in action ? (action as { actor: { id: string; role?: string } }).actor : undefined,
    });
  }

  /** The host vouches for its actor; a handler may have filled one in from sensitive values. */
  function handlerActor(action: StoreAction, chain?: HandlerChain) {
    if (!('actor' in action)) return undefined;
    return chain?.byHandler ? sensitivity.redactValue(action.actor) : action.actor;
  }

  function applyAction(action: StoreAction, chain?: HandlerChain) {
    if (handlers) {
      if (action.type === 'FIELD_CHANGED' && chain?.byHandler) {
        sensitivity.markCopy(action.componentId, action.field, action.value);
      }
      sensitivity.trackAction(action);
    }

    const violation = checkPolicy(action);

    // Log the action
    logAction(action, chain, violation);

    if (violation) {
      callListeners(() => options.onPolicyViolation?.(violation));
      // hosts mirror the event log from `subscribe`, so a new entry has to wake them
      callListeners(notify);
      return;
    }

    // Emit on bus
    callListeners(() => eventBus.emit(action));

    const before = state.components.get(action.componentId);
    const previous = before && { values: before.values, touched: before.touched };

    // Process the action
    switch (action.type) {
      case 'FIELD_CHANGED': {
        const comp = state.components.get(action.componentId);
        if (comp) {
          comp.values = { ...comp.values, [action.field]: action.value };
          comp.touched = true;
          // Store both flat (for backward compat) and nested (for {{componentId.field}} resolution)
          state.bindings[action.field] = action.value;
          placeholderBindings.delete(action.field);
          if (
            !state.bindings[action.componentId] ||
            typeof state.bindings[action.componentId] !== 'object'
          ) {
            state.bindings[action.componentId] = {};
          }
          (state.bindings[action.componentId] as Record<string, unknown>)[action.field] =
            action.value;
          dataManager.onBindingsChanged(state.bindings);
        }
        break;
      }
      case 'COMPONENT_RENDERED': {
        // No state change needed
        break;
      }
      case 'APPROVAL_GRANTED': {
        const comp = state.components.get(action.componentId);
        if (comp) {
          comp.values = { ...comp.values, status: 'approved', approvedBy: action.actor };
          state.bindings[`${action.componentId}.status`] = 'approved';
          dataManager.onBindingsChanged(state.bindings);
        }
        break;
      }
      case 'APPROVAL_DENIED': {
        const comp = state.components.get(action.componentId);
        if (comp) {
          comp.values = {
            ...comp.values,
            status: 'denied',
            deniedBy: action.actor,
            deniedReason: action.reason,
          };
          state.bindings[`${action.componentId}.status`] = 'denied';
          dataManager.onBindingsChanged(state.bindings);
        }
        break;
      }
      case 'ACTION_TRIGGERED':
      case 'INTEGRATION_CALLED':
        // Handled by attachable handlers
        break;
    }

    runHandlers(action, previous, chain);
    callListeners(notify);
  }

  function callListeners(call: () => void) {
    if (handlers) handlers.callListeners(call);
    else call();
  }

  function runHandlers(
    action: StoreAction,
    previous: Pick<ComponentState, 'values' | 'touched'> | undefined,
    chain?: HandlerChain,
  ) {
    const comp = state.components.get(action.componentId);
    if (!handlers || !comp || !previous) return;
    if (action.type === 'ACTION_TRIGGERED') {
      handlers.actionTriggered(action, chain);
      return;
    }
    if (comp.touched === previous.touched && isSameData(comp.values, previous.values)) return;
    handlers.stateChanged(comp, chain);
  }

  const store: DocumentStore = {
    getState() {
      return state;
    },

    getBindings() {
      return state.bindings;
    },

    getComponentState(id) {
      return state.components.get(id);
    },

    resolveBinding(expr) {
      return resolveValue(expr, state.bindings);
    },

    dispatch(action) {
      if (handlers) handlers.dispatch(action);
      else applyAction(action);
    },

    checkPolicy,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getEventLog() {
      return eventLog;
    },

    getEventBus() {
      return eventBus;
    },

    getPolicyEngine() {
      return policy;
    },

    updateAst(newAst: MdmaRoot) {
      // Collect new component IDs from the updated AST
      const newIds = new Set<string>();
      for (const child of newAst.children) {
        if (isMdmaBlock(child)) {
          newIds.add(child.component.id);
        } else if (isPendingMdmaBlock(child)) {
          // During streaming, a previously-parsed block may temporarily revert
          // to a code node (incomplete YAML). Extract its ID from partial YAML
          // so we preserve its state instead of deleting it.
          const pendingId = extractIdFromYaml((child as { value?: string }).value);
          if (pendingId) newIds.add(pendingId);
        }
      }

      // Remove components that no longer exist in the new AST
      for (const id of state.components.keys()) {
        if (!newIds.has(id)) {
          state.components.delete(id);
          redactionCtx.sensitiveComponents.delete(id);
          handlers?.detach(id);
          unregisterComponentDataSlots(id);
        }
      }

      // Add new components, preserve existing ones
      buildComponents(() => {
        for (const child of newAst.children) {
          if (!isMdmaBlock(child)) continue;
          const comp = child.component;

          // If this component already exists with the same type, keep its state — this preserves
          // in-flight values/touched/focus across streamed re-parses. If the type changed, an
          // earlier partial parse produced a placeholder/truncated type (e.g. `approval-gat` before
          // the streamed `approval-gate` completed), so fall through and re-initialize from scratch.
          const existing = state.components.get(comp.id);
          if (existing && existing.type === comp.type && !handlers?.isOtherVariant(comp)) {
            trackForHandlers(comp, existing);
            syncComponentDataSlots(comp);
            continue;
          }
          redactionCtx.sensitiveComponents.delete(comp.id);

          // New (or retyped) component — initialize with defaults
          const compState: ComponentState = {
            id: comp.id,
            type: comp.type,
            values: {},
            errors: [],
            touched: false,
            visible: resolveValue(comp.visible, state.bindings) !== false,
            disabled: resolveValue(comp.disabled, state.bindings) === true,
          };

          if (comp.sensitive) {
            redactionCtx.sensitiveComponents.add(comp.id);
          }

          if (comp.type === 'form') {
            for (const field of comp.fields) {
              if (field.sensitive) {
                redactionCtx.sensitiveFields.add(field.name);
              }
              if (field.defaultValue !== undefined) {
                compState.values[field.name] = field.defaultValue;
                // Only set binding if not already set by user interaction
                if (!(field.name in state.bindings) || placeholderBindings.has(field.name)) {
                  state.bindings[field.name] = field.defaultValue;
                  placeholderBindings.delete(field.name);
                }
                if (!state.bindings[comp.id] || typeof state.bindings[comp.id] !== 'object') {
                  state.bindings[comp.id] = {};
                }
                const nested = state.bindings[comp.id] as Record<string, unknown>;
                if (!(field.name in nested)) {
                  nested[field.name] = field.defaultValue;
                }
              }
            }
          }

          addComponent(comp, compState);
        }
      });

      notify();
    },

    getDataState(key) {
      return dataManager.getState(key);
    },

    setDataPage(key, page) {
      dataManager.setPage(key, page);
    },

    setDataSort(key, sort) {
      dataManager.setSort(key, sort);
    },

    setDataFilter(key, filter) {
      dataManager.setFilter(key, filter);
    },

    retryData(key) {
      dataManager.retry(key);
    },

    async resolveAllData() {
      await dataManager.resolveAll();
    },

    dispose() {
      disposed = true;
      handlers?.dispose();
      listeners.clear();
      dataManager.dispose();
      optionSlots.clear();
    },
  };

  return store;
}

function actionPayload(action: StoreAction): Record<string, unknown> {
  const payload = serializeFiles({ ...action }) as Record<string, unknown>;
  payload.type = undefined;
  payload.componentId = undefined;
  return payload;
}

function violationPayload(violation: PolicyViolation): Record<string, unknown> {
  const { type, componentId: _logged, ...details } = violation.action;
  const { policyAction, reason } = violation;
  const payload = { ...details, policyAction, reason, deniedAction: type };
  // `redactPayload` cannot hash an undefined entry of a sensitive component
  const defined = Object.entries(payload).filter(([, value]) => value !== undefined);
  return serializeFiles(Object.fromEntries(defined)) as Record<string, unknown>;
}

function isMdmaBlock(node: unknown): node is MdmaBlock {
  return (
    typeof node === 'object' &&
    node !== null &&
    'type' in node &&
    (node as { type: string }).type === 'mdmaBlock'
  );
}

/** Detect code blocks with lang="mdma" that weren't converted to MdmaBlock
 *  (incomplete YAML during streaming or validation failure). */
function isPendingMdmaBlock(node: unknown): boolean {
  return (
    typeof node === 'object' &&
    node !== null &&
    'type' in node &&
    (node as { type: string }).type === 'code' &&
    'lang' in node &&
    (node as { lang: string }).lang === 'mdma'
  );
}

/** Extract the `id` field from partial YAML content. */
function extractIdFromYaml(yaml?: string): string | null {
  if (!yaml) return null;
  const match = yaml.match(/^\s*id:\s*(\S+)/m);
  return match ? match[1] : null;
}
