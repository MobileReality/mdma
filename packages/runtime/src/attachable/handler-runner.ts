import type { MdmaBlock, StoreAction } from '@mobile-reality/mdma-spec';
import type {
  AttachableContext,
  AttachableHandler,
  AttachableRegistry,
  ComponentState,
} from './registry.js';

type MdmaComponent = MdmaBlock['component'];

export type HandlerHook = 'initialize' | 'onAction' | 'onStateChange';

export interface HandlerErrorInfo {
  componentId: string;
  /** The type the handler is registered under. */
  handlerType: string;
  hook: HandlerHook;
  error: unknown;
}

/** How many actions in a row may be dispatched by handlers reacting to each other. */
const MAX_CHAIN_DEPTH = 10;

/** How many actions handlers may dispatch for one host action before the event loop turns. */
const MAX_CHAIN_ACTIONS = 1000;

/** What one host action set off. Shared by everything handlers dispatch in response, also later. */
interface ChainBudget {
  used: number;
  reported: boolean;
}

type TriggeredAction = Extract<StoreAction, { type: 'ACTION_TRIGGERED' }>;

/** Links an action to the handler hook it was dispatched in. Other actions have no chain. */
export interface HandlerChain {
  depth: number;
  budget: ChainBudget;
  /** False when a subscriber or bus listener dispatched it while a hook was running. */
  byHandler: boolean;
  /** The action whose `onAction` dispatched this one. */
  handling?: TriggeredAction;
}

interface HookRun {
  componentId: string;
  handler: AttachableHandler;
  hook: HandlerHook;
  chain: HandlerChain;
  handling?: TriggeredAction;
}

/** Passed to `onHandlerError` when handlers keep triggering each other. */
export class HandlerChainLimitError extends Error {
  constructor() {
    super(
      `Handlers keep triggering each other (limit: ${MAX_CHAIN_DEPTH} actions in a row, ${MAX_CHAIN_ACTIONS} in total); further actions are applied without calling handlers`,
    );
    this.name = 'HandlerChainLimitError';
  }
}

interface HandlerRunnerOptions {
  registry: AttachableRegistry;
  policy: AttachableContext['policy'];
  getState: () => Record<string, unknown>;
  resolveBinding: (expr: string) => unknown;
  dispatch: (action: StoreAction, chain?: HandlerChain) => void;
  onError?: (info: HandlerErrorInfo) => void;
}

export class HandlerRunner {
  private readonly components = new Map<string, MdmaComponent>();
  private initializing = 0;
  private running: HookRun | undefined;
  private inListener = false;
  private disposed = false;
  private deferred: Array<() => void> = [];

  constructor(private readonly options: HandlerRunnerOptions) {}

  dispose(): void {
    this.disposed = true;
  }

  /** While a hook runs, a direct `store.dispatch` counts towards the limits of that hook. */
  dispatch(action: StoreAction): void {
    if (this.running) this.dispatchFrom(this.running, action, !this.inListener);
    else this.options.dispatch(action);
  }

  /** Runs host listeners, whose own dispatches are not the work of the handler that woke them. */
  callListeners(call: () => void): void {
    const outer = this.inListener;
    this.inListener = true;
    try {
      call();
    } finally {
      this.inListener = outer;
    }
  }

  attach(component: MdmaComponent): void {
    this.components.set(component.id, component);
  }

  detach(componentId: string): void {
    this.components.delete(componentId);
  }

  /** True when a re-parse turned a `custom` block into another variant (e.g. a half-streamed name). */
  isOtherVariant(component: MdmaComponent): boolean {
    const previous = this.components.get(component.id);
    return (
      previous !== undefined &&
      previous.type === component.type &&
      this.find(previous)?.handler !== this.find(component)?.handler
    );
  }

  /**
   * Holds back what handlers dispatch while `create` builds components: the action may target a
   * component that does not exist yet.
   */
  runInitialization(create: () => void): void {
    this.initializing++;
    try {
      create();
    } finally {
      this.initializing--;
    }
    if (this.initializing > 0) return;
    const pending = this.deferred;
    this.deferred = [];
    for (const run of pending) run();
  }

  /** Document defaults, `visible: false` and `disabled: true` in `base` win over the handler. */
  initialize(component: MdmaComponent, base: ComponentState): ComponentState {
    const target = this.find(component);
    const initialize = target?.handler.initialize;
    if (this.disposed || !target || !initialize) return base;

    let state: ComponentState | undefined;
    const run: HookRun = {
      componentId: component.id,
      handler: target.handler,
      hook: 'initialize',
      chain: newChain(),
    };
    this.guard(run, () => {
      const result: unknown = initialize.call(target.handler, this.context(run), target.props);
      if (!isComponentState(result)) {
        // an async initialize must not leave an unhandled rejection behind
        Promise.resolve(result).catch(() => {});
        throw new TypeError('initialize must return a ComponentState with a `values` object');
      }
      state = result;
    });
    if (!state) return base;

    return {
      ...base,
      values: { ...state.values, ...base.values },
      errors: Array.isArray(state.errors) ? [...state.errors] : base.errors,
      touched: state.touched === true,
      visible: base.visible && state.visible !== false,
      disabled: base.disabled || state.disabled === true,
    };
  }

  actionTriggered(action: TriggeredAction, chain?: HandlerChain): void {
    const { componentId, actionId, payload } = action;
    const handling = chain?.handling;
    // handlers forward the action they are handling to the event bus this way
    const isForwarded =
      chain?.byHandler && handling?.componentId === componentId && handling.actionId === actionId;
    if (isForwarded) return;
    this.runHook(
      componentId,
      'onAction',
      (handler, ctx) => handler.onAction?.(ctx, actionId, payload),
      chain,
      action,
    );
  }

  stateChanged(state: ComponentState, chain?: HandlerChain): void {
    this.runHook(
      state.id,
      'onStateChange',
      (handler, ctx) =>
        handler.onStateChange?.(ctx, {
          ...state,
          values: { ...state.values },
          errors: [...state.errors],
        }),
      chain,
    );
  }

  private runHook(
    componentId: string,
    hook: 'onAction' | 'onStateChange',
    call: (handler: AttachableHandler, ctx: AttachableContext) => unknown,
    chain: HandlerChain = newChain(),
    handling?: TriggeredAction,
  ): void {
    const component = this.components.get(componentId);
    const handler = component && this.find(component)?.handler;
    if (this.disposed || !handler?.[hook]) return;
    const run: HookRun = { componentId, handler, hook, chain, handling };
    const { depth, budget } = chain;
    if (depth > MAX_CHAIN_DEPTH || budget.used > MAX_CHAIN_ACTIONS) {
      if (!budget.reported) this.report(run, new HandlerChainLimitError());
      budget.reported = true;
      return;
    }
    this.guard(run, () => call(handler, this.context(run)));
  }

  private find(
    component: MdmaComponent,
  ): { handler: AttachableHandler; props: unknown } | undefined {
    const { registry } = this.options;
    if (component.type === 'custom') {
      const variant = registry.get(component.name);
      if (variant) return { handler: variant, props: component.props };
    }
    const handler = registry.get(component.type);
    return handler && { handler, props: component };
  }

  private context(run: HookRun): AttachableContext {
    const { policy, getState, resolveBinding } = this.options;
    return {
      componentId: run.componentId,
      policy,
      getState,
      resolveBinding,
      dispatch: (action) => {
        if (!this.disposed) this.dispatchFrom(run, action, true);
      },
    };
  }

  private dispatchFrom(run: HookRun, action: StoreAction, byHandler: boolean): void {
    // a handler may keep the ctx of an earlier hook and use it in a deeper one
    const { running } = this;
    const source = running && running.chain.depth > run.chain.depth ? running : run;
    const { depth, budget } = source.chain;
    const send = () => {
      if (budget.used === 0) {
        // work spread over time (a ticking timer) may go on; only a burst counts against the limit
        setTimeout(() => {
          budget.used = 0;
          budget.reported = false;
        });
      }
      budget.used++;
      this.options.dispatch(action, {
        depth: depth + 1,
        budget,
        byHandler,
        handling: source.handling,
      });
    };
    if (this.initializing > 0) this.deferred.push(() => this.guard(run, send));
    else send();
  }

  private guard(run: HookRun, call: () => unknown): void {
    const outer = this.running;
    const outerInListener = this.inListener;
    this.running = run;
    this.inListener = false;
    try {
      const result = call();
      if (result !== undefined) {
        Promise.resolve(result).catch((error) => this.report(run, error));
      }
    } catch (error) {
      this.report(run, error);
    } finally {
      this.running = outer;
      this.inListener = outerInListener;
    }
  }

  private report({ componentId, handler, hook }: HookRun, error: unknown): void {
    const info = { componentId, handlerType: handler.definition.type, hook, error };
    if (!this.options.onError) {
      logHandlerError(info);
      return;
    }
    try {
      const result: unknown = this.options.onError(info);
      if (result !== undefined) Promise.resolve(result).catch(() => logHandlerError(info));
    } catch {
      logHandlerError(info);
    }
  }
}

function newChain(): HandlerChain {
  return { depth: 0, budget: { used: 0, reported: false }, byHandler: false };
}

function isComponentState(value: unknown): value is ComponentState {
  const values = (value as ComponentState | null | undefined)?.values;
  return typeof values === 'object' && values !== null;
}

// the message is left out on purpose: handler errors can quote what the user typed
function logHandlerError({ componentId, handlerType, hook, error }: HandlerErrorInfo): void {
  const name = error instanceof Error ? error.name : typeof error;
  console.error(
    `[mdma] ${hook} of the "${handlerType}" handler failed for component "${componentId}" (${name}). Pass onHandlerError to createDocumentStore to get the error.`,
  );
}
