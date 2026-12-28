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
const MAX_HANDLER_CHAIN = 10;

class HandlerChainLimitError extends Error {
  constructor() {
    super(
      `Handlers dispatched more than ${MAX_HANDLER_CHAIN} actions in a chain; the last action was applied without calling handlers`,
    );
    this.name = 'HandlerChainLimitError';
  }
}

interface HandlerRunnerOptions {
  registry: AttachableRegistry;
  policy: AttachableContext['policy'];
  getState: () => Record<string, unknown>;
  resolveBinding: (expr: string) => unknown;
  /** `chain` is how many handler-made actions led to this one, itself included. */
  dispatch: (action: StoreAction, chain: number) => void;
  onError?: (info: HandlerErrorInfo) => void;
}

export class HandlerRunner {
  private readonly components = new Map<string, MdmaComponent>();
  private initializing = 0;
  private running = 0;
  private deferred: Array<() => void> = [];

  constructor(private readonly options: HandlerRunnerOptions) {}

  /**
   * The chain position of an action dispatched right now without `ctx`: above 0 while a hook runs,
   * so a handler that calls the store directly is bound by the same rules.
   */
  get currentChain(): number {
    return this.running;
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
    this.guard(component.id, target.handler, 'initialize', 0, () => {
      const result: unknown = initialize.call(
        target.handler,
        this.context(component.id, target.handler, 'initialize', 0),
        target.props,
      );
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

  actionTriggered(action: Extract<StoreAction, { type: 'ACTION_TRIGGERED' }>, chain: number): void {
    this.runHook(action.componentId, 'onAction', chain, (handler, ctx) =>
      handler.onAction?.(ctx, action.actionId, action.payload),
    );
  }

  stateChanged(state: ComponentState, chain: number): void {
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
    chain: number,
    call: (handler: AttachableHandler, ctx: AttachableContext) => unknown,
  ): void {
    const component = this.components.get(componentId);
    const handler = component && this.find(component)?.handler;
    if (!handler?.[hook]) return;
    if (chain > MAX_HANDLER_CHAIN) {
      this.report(componentId, handler, hook, new HandlerChainLimitError());
      return;
    }
    this.guard(componentId, handler, hook, chain, () =>
      call(handler, this.context(componentId, handler, hook, chain)),
    );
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

  private context(
    componentId: string,
    handler: AttachableHandler,
    hook: HandlerHook,
    chain: number,
  ): AttachableContext {
    const { policy, getState, resolveBinding, dispatch } = this.options;
    return {
      componentId,
      policy,
      getState,
      resolveBinding,
      dispatch: (action) => {
        if (this.initializing > 0) {
          this.deferred.push(() =>
            this.guard(componentId, handler, hook, chain, () => dispatch(action, chain + 1)),
          );
          return;
        }
        dispatch(action, chain + 1);
      },
    };
  }

  private guard(
    componentId: string,
    handler: AttachableHandler,
    hook: HandlerHook,
    chain: number,
    call: () => unknown,
  ): void {
    const outer = this.running;
    this.running = chain + 1;
    try {
      const result = call();
      if (result !== undefined) {
        Promise.resolve(result).catch((error) => this.report(componentId, handler, hook, error));
      }
    } catch (error) {
      this.report(componentId, handler, hook, error);
    } finally {
      this.running = outer;
    }
  }

  private report(
    componentId: string,
    handler: AttachableHandler,
    hook: HandlerHook,
    error: unknown,
  ): void {
    const info = { componentId, handlerType: handler.definition.type, hook, error };
    if (!this.options.onError) {
      logHandlerError(info);
      return;
    }
    try {
      this.options.onError(info);
    } catch {
      logHandlerError(info);
    }
  }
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
