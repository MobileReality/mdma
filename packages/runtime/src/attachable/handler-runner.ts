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

/** Where a handler-made action stands in its chain. The host's own actions have none. */
export interface HandlerChain {
  depth: number;
  budget: ChainBudget;
}

interface HookRun {
  componentId: string;
  handler: AttachableHandler;
  hook: HandlerHook;
  chain: HandlerChain;
}

class HandlerChainLimitError extends Error {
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
  private deferred: Array<() => void> = [];

  constructor(private readonly options: HandlerRunnerOptions) {}

  /** While a hook runs, a direct `store.dispatch` is treated like `ctx.dispatch` of that hook. */
  dispatch(action: StoreAction): void {
    if (this.running) this.dispatchFrom(this.running, action);
    else this.options.dispatch(action);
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
    if (!target || !initialize) return base;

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

  actionTriggered(
    action: Extract<StoreAction, { type: 'ACTION_TRIGGERED' }>,
    chain?: HandlerChain,
  ): void {
    this.runHook(action.componentId, 'onAction', chain, (handler, ctx) =>
      handler.onAction?.(ctx, action.actionId, action.payload),
    );
  }

  stateChanged(state: ComponentState, chain?: HandlerChain): void {
    this.runHook(state.id, 'onStateChange', chain, (handler, ctx) =>
      handler.onStateChange?.(ctx, {
        ...state,
        values: { ...state.values },
        errors: [...state.errors],
      }),
    );
  }

  private runHook(
    componentId: string,
    hook: 'onAction' | 'onStateChange',
    chain: HandlerChain = newChain(),
    call: (handler: AttachableHandler, ctx: AttachableContext) => unknown,
  ): void {
    const component = this.components.get(componentId);
    const handler = component && this.find(component)?.handler;
    if (!handler?.[hook]) return;
    const run: HookRun = { componentId, handler, hook, chain };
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
      dispatch: (action) => this.dispatchFrom(run, action),
    };
  }

  private dispatchFrom(run: HookRun, action: StoreAction): void {
    const { depth, budget } = run.chain;
    const send = () => {
      if (budget.used === 0) {
        // work spread over time (a ticking timer) may go on; only a burst counts against the limit
        setTimeout(() => {
          budget.used = 0;
          budget.reported = false;
        });
      }
      budget.used++;
      this.options.dispatch(action, { depth: depth + 1, budget });
    };
    if (this.initializing > 0) this.deferred.push(() => this.guard(run, send));
    else send();
  }

  private guard(run: HookRun, call: () => unknown): void {
    const outer = this.running;
    this.running = run;
    try {
      const result = call();
      if (result !== undefined) {
        Promise.resolve(result).catch((error) => this.report(run, error));
      }
    } catch (error) {
      this.report(run, error);
    } finally {
      this.running = outer;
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
  return { depth: 0, budget: { used: 0, reported: false } };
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
