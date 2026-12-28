import type { AttachableDefinition, MdmaRoot, Policy } from '@mobile-reality/mdma-spec';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type AttachableContext,
  type AttachableHandler,
  AttachableRegistry,
  type ComponentState,
  type DocumentStoreOptions,
  type HandlerErrorInfo,
  PolicyViolationError,
  createDocumentStore,
  hashValue,
} from '../src/index.js';

const CHAIN_LIMIT = 10;

const schema = {} as AttachableDefinition['schema'];

function makeAst(...components: Array<Record<string, unknown>>): MdmaRoot {
  return {
    type: 'root',
    children: components.map((component) => ({ type: 'mdmaBlock', rawYaml: '', component })),
  } as unknown as MdmaRoot;
}

function handler(type: string, hooks: Omit<AttachableHandler, 'definition'>): AttachableHandler {
  return { definition: { type, schema, description: type, version: '1' }, ...hooks };
}

function initialized(
  values: Record<string, unknown>,
  overrides: Partial<ComponentState> = {},
): ComponentState {
  return {
    id: 'from-handler',
    type: 'from-handler',
    values,
    errors: [],
    touched: false,
    visible: true,
    disabled: false,
    ...overrides,
  };
}

function storeWith(
  ast: MdmaRoot,
  handlers: AttachableHandler[],
  options: Omit<DocumentStoreOptions, 'registry'> = {},
) {
  const registry = new AttachableRegistry();
  for (const entry of handlers) registry.register(entry);
  const errors: HandlerErrorInfo[] = [];
  const store = createDocumentStore(ast, {
    onHandlerError: (info) => errors.push(info),
    ...options,
    registry,
  });
  return { store, errors };
}

const button = { id: 'my-button', type: 'button', text: 'Go', onAction: 'go' };
const click = { type: 'ACTION_TRIGGERED', componentId: 'my-button', actionId: 'go' } as const;

function form(id: string, ...fields: Array<Record<string, unknown>>) {
  return {
    id,
    type: 'form',
    fields: fields.map((field) => ({ type: 'text', label: 'Field', ...field })),
    onSubmit: 'submit',
  };
}

function setField(componentId: string, field: string, value: unknown) {
  return { type: 'FIELD_CHANGED', componentId, field, value } as const;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('handler lifecycle (issue #106)', () => {
  it('initializes a component from its handler', () => {
    const initialize = vi.fn(() => initialized({ clicks: 0 }));
    const { store } = storeWith(makeAst(button), [handler('button', { initialize })]);

    expect(store.getComponentState('my-button')).toMatchObject({
      id: 'my-button',
      type: 'button',
      values: { clicks: 0 },
    });
    expect(initialize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ componentId: 'my-button' }),
      button,
    );
  });

  it('calls onAction with the action id and payload', () => {
    const onAction = vi.fn();
    const { store } = storeWith(makeAst(button), [handler('button', { onAction })]);

    store.dispatch({ ...click, payload: { from: 'test' } });

    expect(onAction).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ componentId: 'my-button' }),
      'go',
      { from: 'test' },
    );
  });

  it('calls onStateChange with the new state after a field change', () => {
    const seen: unknown[] = [];
    const { store } = storeWith(makeAst(form('f', { name: 'a' })), [
      handler('form', {
        onStateChange: (ctx, state) => seen.push([state.values, state.touched, ctx.getState().a]),
      }),
    ]);

    store.dispatch(setField('f', 'a', 'x'));

    expect(seen).toEqual([[{ a: 'x' }, true, 'x']]);
  });

  it('calls onStateChange after an approval', () => {
    const onStateChange = vi.fn();
    const { store } = storeWith(makeAst({ id: 'gate', type: 'approval-gate', title: 'T' }), [
      handler('approval-gate', { onStateChange }),
    ]);

    store.dispatch({ type: 'APPROVAL_GRANTED', componentId: 'gate', actor: { id: 'u' } });

    expect(onStateChange.mock.calls[0][1].values.status).toBe('approved');
  });

  it('initializes only what updateAst adds', () => {
    const initialize = vi.fn((ctx: AttachableContext) => initialized({ from: ctx.componentId }));
    const { store } = storeWith(makeAst(button), [handler('button', { initialize })]);
    store.dispatch(setField('my-button', 'from', 'user'));

    store.updateAst(makeAst(button, { ...button, id: 'second' }));

    expect(initialize.mock.calls.map(([ctx]) => ctx.componentId)).toEqual(['my-button', 'second']);
    expect(store.getComponentState('my-button')?.values.from).toBe('user');
    expect(store.getComponentState('second')?.values.from).toBe('second');
  });

  it('initializes a component whose streamed type completed in a later parse', () => {
    const { store } = storeWith(makeAst({ id: 'gate', type: 'approval-gat' }), [
      handler('approval-gate', { initialize: () => initialized({ status: 'pending' }) }),
    ]);

    store.updateAst(makeAst({ id: 'gate', type: 'approval-gate', title: 'T' }));

    expect(store.getComponentState('gate')?.values.status).toBe('pending');
  });

  it('runs no hook for another component, an unknown one or a removed one', () => {
    const onAction = vi.fn();
    const { store } = storeWith(makeAst(button, { id: 'c', type: 'callout', content: 'x' }), [
      handler('button', { onAction }),
    ]);

    store.dispatch({ ...click, componentId: 'c' });
    store.dispatch({ ...click, componentId: 'missing' });
    store.updateAst(makeAst());
    store.dispatch(click);

    expect(onAction).not.toHaveBeenCalled();
  });

  it('passes only triggered actions to onAction', () => {
    const onAction = vi.fn();
    const { store } = storeWith(makeAst(button), [handler('button', { onAction })]);

    store.dispatch(setField('my-button', 'x', 1));
    store.dispatch({ type: 'COMPONENT_RENDERED', componentId: 'my-button' });
    store.dispatch({
      type: 'INTEGRATION_CALLED',
      componentId: 'my-button',
      integrationId: 'i',
      result: 1,
    });

    expect(onAction).not.toHaveBeenCalled();
  });

  it('does not call onStateChange when nothing changed', () => {
    const onStateChange = vi.fn();
    const { store } = storeWith(makeAst(form('f', { name: 'a' })), [
      handler('form', { onStateChange }),
    ]);

    store.dispatch(setField('f', 'a', 'x'));
    store.dispatch(setField('f', 'a', 'x'));
    store.dispatch({ ...click, componentId: 'f' });

    expect(onStateChange).toHaveBeenCalledOnce();
  });

  it('calls onStateChange when a data source drops a stale value', async () => {
    const onStateChange = vi.fn();
    const field = { name: 'city', type: 'select', options: { source: 'cities' } };
    const { store } = storeWith(
      makeAst(form('f', { ...field, defaultValue: 'gone' })),
      [handler('form', { onStateChange })],
      { dataSources: { cities: [{ label: 'Warsaw', value: 'waw' }] } },
    );
    await store.resolveAllData();

    expect(store.getComponentState('f')?.values).toEqual({});
    expect(onStateChange).toHaveBeenCalledOnce();
    expect(onStateChange.mock.calls[0][1].values).toEqual({});
  });

  it('hands handlers a copy of the state', () => {
    const { store } = storeWith(makeAst(form('f', { name: 'a' })), [
      handler('form', {
        onStateChange: (_ctx, state) => {
          state.values.a = 'mutated';
        },
      }),
    ]);

    store.dispatch(setField('f', 'a', 'x'));

    expect(store.getComponentState('f')?.values.a).toBe('x');
  });

  it('gives handlers bindings and the store policy', () => {
    const policy: Policy = {
      version: 1,
      defaultEffect: 'allow',
      rules: [{ action: 'webhook_call', environments: ['preview'], effect: 'deny' }],
    };
    const resolved: unknown[] = [];
    const { store, errors } = storeWith(
      makeAst(button, form('f', { name: 'a', defaultValue: 'x' })),
      [
        handler('button', {
          onAction: (ctx) => {
            resolved.push(ctx.resolveBinding('{{f.a}}'), ctx.getState().a);
            ctx.policy.enforce('webhook_call');
          },
        }),
      ],
      { policy, environment: 'preview' },
    );

    store.dispatch(click);

    expect(resolved).toEqual(['x', 'x']);
    expect(errors[0].error).toBeInstanceOf(PolicyViolationError);
  });
});

describe('custom component variants', () => {
  const pad = { id: 'pad', type: 'custom', name: 'signature-pad', props: { width: 10 } };

  it('uses the handler registered under the variant name, with its props', () => {
    const onAction = vi.fn();
    const { store } = storeWith(makeAst(pad), [
      handler('signature-pad', {
        initialize: (_ctx, props) => initialized({ props }),
        onAction,
      }),
    ]);
    store.dispatch({ ...click, componentId: 'pad' });

    expect(store.getComponentState('pad')).toMatchObject({
      type: 'custom',
      values: { props: { width: 10 } },
    });
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('initializes again when a streamed variant name completes, and only then', () => {
    const initialize = vi.fn(() => initialized({ strokes: 0 }));
    const { store } = storeWith(makeAst({ ...pad, name: 'signature-pa' }), [
      handler('signature-pad', { initialize }),
    ]);
    expect(store.getComponentState('pad')?.values).toEqual({});

    store.updateAst(makeAst(pad));
    store.dispatch(setField('pad', 'strokes', 3));
    store.updateAst(makeAst({ ...pad, props: { width: 20 } }));

    expect(initialize).toHaveBeenCalledOnce();
    expect(store.getComponentState('pad')?.values.strokes).toBe(3);
  });
});

describe('precedence of the initial state', () => {
  const placeholders = handler('form', {
    initialize: () => initialized({ a: 'handler', b: 'handler', c: 'handler' }),
  });
  const abc = form('f', { name: 'a' }, { name: 'b', defaultValue: 'default' }, { name: 'c' });
  const expected = { a: 'handler', b: 'default', c: 'restored' };

  it('puts initialState over document defaults over the handler, at creation and in updateAst', () => {
    const options = { initialState: { f: { c: 'restored' } } };
    const { store: created } = storeWith(makeAst(abc), [placeholders], options);
    const { store: updated } = storeWith(makeAst(), [placeholders], options);
    updated.updateAst(makeAst(abc));

    expect(created.getComponentState('f')?.values).toEqual(expected);
    expect(updated.getComponentState('f')?.values).toEqual(expected);
  });

  it('leaves bindings and the event log as they are without a handler', () => {
    const plain = createDocumentStore(makeAst(abc));
    const { store } = storeWith(makeAst(abc), [placeholders]);

    expect(store.getBindings()).toEqual(plain.getBindings());
    expect(store.getEventLog().size()).toBe(0);
  });

  it('lets a handler hide or disable a component but not undo the document', () => {
    const { store } = storeWith(
      makeAst({ ...button, visible: false, disabled: true }, { ...button, id: 'open' }),
      [
        handler('button', {
          initialize: (ctx) => {
            const restrict = ctx.componentId === 'open';
            return initialized({}, { visible: !restrict, disabled: restrict });
          },
        }),
      ],
    );

    expect(store.getComponentState('my-button')).toMatchObject({ visible: false, disabled: true });
    expect(store.getComponentState('open')).toMatchObject({ visible: false, disabled: true });
  });
});

describe('failing handlers', () => {
  const fail = () => {
    throw new Error('boom');
  };

  it('keeps the document state when initialize throws or returns something else', () => {
    const ast = makeAst(form('f', { name: 'a', defaultValue: 'x' }), button);
    const { store, errors } = storeWith(ast, [
      handler('form', { initialize: fail }),
      handler('button', { initialize: (() => ({ clicks: 0 })) as never }),
    ]);

    expect(store.getComponentState('f')?.values).toEqual({ a: 'x' });
    expect(store.getComponentState('my-button')?.values).toEqual({});
    expect(errors.map((e) => [e.componentId, e.hook])).toEqual([
      ['f', 'initialize'],
      ['my-button', 'initialize'],
    ]);
  });

  it('keeps the update and notifies subscribers when a hook throws', () => {
    const { store, errors } = storeWith(makeAst(form('f', { name: 'a' })), [
      handler('form', { onAction: fail, onStateChange: fail }),
    ]);
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch(setField('f', 'a', 'x'));
    store.dispatch({ ...click, componentId: 'f' });

    expect(store.getComponentState('f')?.values.a).toBe('x');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(errors.map((e) => e.hook)).toEqual(['onStateChange', 'onAction']);
    expect(store.getEventLog().size()).toBe(2);
  });

  it('reports rejections instead of leaving them unhandled', async () => {
    const reject = async () => fail();
    const ast = makeAst(form('f', { name: 'a' }), button);
    const { store, errors } = storeWith(ast, [
      handler('form', { onAction: reject, onStateChange: reject }),
      handler('button', { initialize: reject as never }),
    ]);

    store.dispatch(setField('f', 'a', 'x'));
    store.dispatch({ ...click, componentId: 'f' });
    await vi.waitFor(() => expect(errors).toHaveLength(3));

    expect(errors.map((e) => e.hook).sort()).toEqual(['initialize', 'onAction', 'onStateChange']);
  });

  it('logs failures without the message, also when onHandlerError itself fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const leak = handler('button', {
      onAction: () => {
        throw new TypeError('bad value jan@example.com');
      },
    });

    storeWith(makeAst(button), [leak], { onHandlerError: undefined }).store.dispatch(click);
    storeWith(makeAst(button), [leak], { onHandlerError: fail }).store.dispatch(click);
    storeWith(makeAst(button), [leak], { onHandlerError: async () => fail() }).store.dispatch(
      click,
    );
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalledTimes(3));

    for (const [line] of consoleError.mock.calls) {
      expect(line).toContain('TypeError');
      expect(line).toContain('my-button');
      expect(line).not.toContain('jan@example.com');
    }
  });
});

describe('handlers that dispatch', () => {
  it('applies an action dispatched from onAction before dispatch returns', () => {
    const { store } = storeWith(makeAst(button), [
      handler('button', {
        initialize: () => initialized({ clicks: 0 }),
        onAction: (ctx) => {
          const clicks = store.getComponentState(ctx.componentId)?.values.clicks as number;
          ctx.dispatch(setField(ctx.componentId, 'clicks', clicks + 1));
        },
      }),
    ]);

    store.dispatch(click);
    store.dispatch(click);

    expect(store.getComponentState('my-button')?.values.clicks).toBe(2);
    expect(
      store
        .getEventLog()
        .entries()
        .map((e) => e.eventType),
    ).toEqual(['action_triggered', 'field_changed', 'action_triggered', 'field_changed']);
  });

  it('lets a handler derive a field without looping', () => {
    const { store, errors } = storeWith(makeAst(form('f', { name: 'qty' })), [
      handler('form', {
        onStateChange: (ctx, state) =>
          ctx.dispatch(setField('f', 'total', (state.values.qty as number) * 2)),
      }),
    ]);

    store.dispatch(setField('f', 'qty', 4));

    expect(store.getComponentState('f')?.values).toEqual({ qty: 4, total: 8 });
    expect(errors).toEqual([]);
  });

  const count = (ctx: AttachableContext, state: ComponentState) =>
    setField(ctx.componentId, 'n', (state.values.n as number) + 1);

  it('ends a chain that never settles, applying every action', () => {
    const { store, errors } = storeWith(makeAst(form('f', { name: 'n' })), [
      handler('form', { onStateChange: (ctx, state) => ctx.dispatch(count(ctx, state)) }),
    ]);

    store.dispatch(setField('f', 'n', 0));

    expect(store.getComponentState('f')?.values.n).toBe(CHAIN_LIMIT + 1);
    expect(errors).toHaveLength(1);
    expect(errors[0].error).toMatchObject({ name: 'HandlerChainLimitError' });
  });

  it('ends the chain when the handler calls the store instead of ctx', () => {
    const { store, errors } = storeWith(makeAst(form('f', { name: 'n' })), [
      handler('form', { onStateChange: (ctx, state) => store.dispatch(count(ctx, state)) }),
    ]);

    store.dispatch(setField('f', 'n', 0));

    expect(store.getComponentState('f')?.values.n).toBe(CHAIN_LIMIT + 1);
    expect(errors).toHaveLength(1);
  });

  it('ends a chain between two components, also across awaits', async () => {
    const onAction = vi.fn(async (ctx: AttachableContext) => {
      await Promise.resolve();
      ctx.dispatch({ ...click, componentId: ctx.componentId === 'a' ? 'b' : 'a' });
    });
    const { store, errors } = storeWith(makeAst({ ...button, id: 'a' }, { ...button, id: 'b' }), [
      handler('button', { onAction }),
    ]);

    store.dispatch({ ...click, componentId: 'a' });
    await vi.waitFor(() => expect(errors).toHaveLength(1));

    expect(onAction).toHaveBeenCalledTimes(CHAIN_LIMIT + 1);
  });

  it('does not hand a forwarded action back to the handler that forwards it', () => {
    const onAction = vi.fn((ctx: AttachableContext, actionId: string, payload: unknown) =>
      ctx.dispatch({
        type: 'ACTION_TRIGGERED',
        componentId: ctx.componentId,
        actionId,
        payload,
      }),
    );
    const { store, errors } = storeWith(makeAst(button), [handler('button', { onAction })]);

    store.dispatch(click);

    expect(onAction).toHaveBeenCalledOnce();
    expect(store.getEventLog().size()).toBe(2);
    expect(errors).toEqual([]);
  });

  it.each([
    ['numbers', (n: number) => n + 1],
    ['lists', (n: number) => [n]],
  ])('bounds a handler that derives several %s that never settle', (_name, next) => {
    let runs = 0;
    const { store, errors } = storeWith(makeAst(form('f', { name: 'n' })), [
      handler('form', {
        onStateChange: (ctx) => {
          runs++;
          for (const field of ['a', 'b', 'c', 'd']) ctx.dispatch(setField('f', field, next(runs)));
        },
      }),
    ]);

    store.dispatch(setField('f', 'n', 0));

    expect(runs).toBeLessThan(1100);
    expect(store.getEventLog().size()).toBeLessThan(1100);
    expect(errors).toHaveLength(1);
  });

  it('settles when a handler derives equal lists', () => {
    const { store, errors } = storeWith(makeAst(form('f', { name: 'n' })), [
      handler('form', {
        onStateChange: (ctx, state) => {
          ctx.dispatch(setField('f', 'rows', [{ n: state.values.n }]));
          ctx.dispatch(setField('f', 'errors', []));
        },
      }),
    ]);

    store.dispatch(setField('f', 'n', 1));

    expect(store.getComponentState('f')?.values).toEqual({ n: 1, rows: [{ n: 1 }], errors: [] });
    expect(errors).toEqual([]);
  });

  it('lets one hook keep dispatching over time', () => {
    vi.useFakeTimers();
    const onStateChange = vi.fn();
    const { store, errors } = storeWith(makeAst(button), [
      handler('button', {
        onAction: (ctx) => {
          let tick = 0;
          setInterval(() => ctx.dispatch(setField('my-button', 'tick', ++tick)), 1000);
        },
        onStateChange,
      }),
    ]);
    store.dispatch(click);

    vi.advanceTimersByTime(1500 * 1000);

    expect(onStateChange).toHaveBeenCalledTimes(1500);
    expect(errors).toEqual([]);
  });

  it('ends the chain when a handler keeps the ctx of an earlier hook', () => {
    let saved: AttachableContext | undefined;
    const { store, errors } = storeWith(makeAst(form('f', { name: 'n' })), [
      handler('form', {
        initialize: (ctx) => {
          saved = ctx;
          return initialized({});
        },
        onStateChange: (ctx, state) => saved?.dispatch(count(ctx, state)),
      }),
    ]);

    store.dispatch(setField('f', 'n', 0));

    expect(store.getComponentState('f')?.values.n).toBe(CHAIN_LIMIT + 1);
    expect(errors.map((e) => (e.error as Error).name)).toEqual(['HandlerChainLimitError']);
  });

  it('hands a subscriber action to onAction even while the same action is handled', () => {
    const onAction = vi.fn((ctx: AttachableContext) => {
      ctx.dispatch(setField('my-button', 'x', 1));
    });
    const { store } = storeWith(makeAst(button), [handler('button', { onAction })]);
    let repeats = 1;
    store.getEventBus().on('FIELD_CHANGED', () => {
      if (repeats-- > 0) store.dispatch(click);
    });

    store.dispatch(click);

    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('starts a new chain for every host action', () => {
    const { store, errors } = storeWith(makeAst(button), [
      handler('button', {
        onAction: (ctx) => ctx.dispatch(setField(ctx.componentId, 'at', Math.random())),
      }),
    ]);

    for (let i = 0; i < CHAIN_LIMIT * 3; i++) store.dispatch(click);

    expect(errors).toEqual([]);
  });

  it('delivers what initialize dispatches once every component exists', () => {
    const greeter = handler('button', {
      initialize: (ctx) => {
        ctx.dispatch(setField('f', 'a', 'from button'));
        return initialized({});
      },
    });
    const ast = makeAst(button, form('f', { name: 'a' }));
    const { store: created } = storeWith(ast, [greeter]);
    const { store: updated } = storeWith(makeAst(), [greeter]);
    updated.updateAst(ast);

    expect(created.getComponentState('f')?.values.a).toBe('from button');
    expect(updated.getComponentState('f')?.values.a).toBe('from button');
  });

  it('delivers what a handler dispatches on the store during updateAst', () => {
    const { store } = storeWith(makeAst(), [
      handler('button', {
        initialize: () => {
          store.dispatch(setField('f', 'a', 'from button'));
          return initialized({});
        },
      }),
    ]);

    store.updateAst(makeAst(button, form('f', { name: 'a' })));

    expect(store.getComponentState('f')?.values.a).toBe('from button');
  });

  it('keeps onStateChange in order when a subscriber dispatches', () => {
    const seen: unknown[] = [];
    const { store } = storeWith(makeAst(form('f', { name: 'a' })), [
      handler('form', { onStateChange: (_ctx, state) => seen.push(state.values.a) }),
    ]);
    store.subscribe(() => {
      if (store.getComponentState('f')?.values.a === 1) store.dispatch(setField('f', 'a', 2));
    });

    store.dispatch(setField('f', 'a', 1));

    expect(seen).toEqual([1, 2]);
  });

  it('runs no hook after dispose, but still applies host actions', () => {
    const hook = vi.fn();
    const { store } = storeWith(makeAst(button), [
      handler('button', { onAction: hook, onStateChange: hook }),
      handler('callout', { initialize: hook }),
    ]);

    store.dispose();
    store.dispatch(click);
    store.dispatch(setField('my-button', 'x', 1));
    store.updateAst(makeAst(button, { id: 'c', type: 'callout', content: 'x' }));

    expect(hook).not.toHaveBeenCalled();
    expect(store.getComponentState('my-button')?.values).toEqual({ x: 1 });
    expect(store.getEventLog().size()).toBe(2);
  });

  it('ignores a late dispatch after dispose', async () => {
    let finish = () => {};
    const { store } = storeWith(makeAst(button), [
      handler('button', {
        onAction: async (ctx) => {
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
          ctx.dispatch(setField('my-button', 'late', true));
        },
      }),
    ]);
    store.dispatch(click);
    store.dispose();
    finish();
    await new Promise((resolve) => setTimeout(resolve));

    expect(store.getComponentState('my-button')?.values).toEqual({});
    expect(store.getEventLog().size()).toBe(1);
  });
});

describe('audit log of handler actions', () => {
  const secret = 'jan@example.com';
  const contact = form('f', { name: 'email', sensitive: true });

  function logged(store: ReturnType<typeof createDocumentStore>) {
    return JSON.stringify(store.getEventLog().entries());
  }

  it('redacts a sensitive value under any key, in text and nested', () => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) => {
          const { email } = ctx.getState();
          ctx.dispatch({
            type: 'INTEGRATION_CALLED',
            componentId: 'my-button',
            integrationId: 'mailer',
            result: { status: 'sent', to: [email], note: `Sent to ${email}`, email: 'other@x.pl' },
          });
          ctx.dispatch({
            type: 'APPROVAL_GRANTED',
            componentId: 'my-button',
            actor: { id: email as string },
          });
        },
      }),
    ]);
    store.dispatch(setField('f', 'email', secret));

    store.dispatch(click);

    const [, , integration, approval] = store.getEventLog().entries();
    expect(integration).toMatchObject({
      redacted: true,
      payload: {
        integrationId: 'mailer',
        result: { status: 'sent', to: [hashValue(secret)], email: hashValue('other@x.pl') },
      },
    });
    expect(approval.actor?.id).toBe(hashValue(secret));
    expect(logged(store)).not.toContain(secret);
  });

  it('redacts a value the user has since changed and a component that is gone', async () => {
    let finish = () => {};
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: async (ctx) => {
          const { email } = ctx.getState();
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
          ctx.dispatch({ ...click, actionId: 'sent', payload: { to: email } });
          ctx.dispatch(setField('f', 'email', email));
        },
      }),
    ]);
    store.dispatch(setField('f', 'email', secret));
    store.dispatch(click);
    store.dispatch(setField('f', 'email', ''));
    store.updateAst(makeAst(button));
    finish();
    await vi.waitFor(() => expect(store.getEventLog().size()).toBe(5));

    expect(logged(store)).not.toContain(secret);
  });

  it('redacts what initialize dispatches to a sensitive component further down', () => {
    const { store } = storeWith(makeAst(button, contact), [
      handler('button', {
        initialize: (ctx) => {
          ctx.dispatch(setField('f', 'email', secret));
          return initialized({});
        },
      }),
    ]);

    expect(store.getComponentState('f')?.values.email).toBe(secret);
    expect(store.getEventLog().size()).toBe(1);
    expect(logged(store)).not.toContain(secret);
  });

  it('runs the handlers of a sensitive component and hashes its actions', () => {
    const onAction = vi.fn();
    const { store } = storeWith(makeAst({ ...button, sensitive: true }), [
      handler('button', { onAction }),
    ]);

    store.dispatch({ ...click, payload: { to: secret } });

    expect(onAction).toHaveBeenCalledOnce();
    expect(store.getEventLog().entries()[0]).toMatchObject({
      redacted: true,
      payload: { actionId: hashValue('go'), payload: hashValue({ to: secret }) },
    });
  });

  const copyPayload = handler('button', {
    onAction: (ctx, _actionId, payload) =>
      ctx.dispatch({
        type: 'INTEGRATION_CALLED',
        componentId: 'other',
        integrationId: 'copy',
        result: { copy: Object.values(payload as object) },
      }),
  });

  it('redacts what a handler copies out of an action payload', () => {
    const other = { ...button, id: 'other' };
    const { store: sensitive } = storeWith(makeAst({ ...button, sensitive: true }, other), [
      copyPayload,
    ]);
    const { store: field } = storeWith(makeAst(button, other, contact), [copyPayload]);

    sensitive.dispatch({ ...click, payload: { pin: secret } });
    field.dispatch({ ...click, payload: { email: secret } });

    expect(logged(sensitive)).not.toContain(secret);
    expect(JSON.stringify(field.getEventLog().entries()[1])).not.toContain(secret);
  });

  it('redacts cells of sensitive table columns, inline and from a data source', async () => {
    const columns = [
      { key: 'ssn', header: 'SSN', sensitive: true },
      { key: 'city', header: 'City' },
    ];
    const tables = makeAst(
      { id: 'inline', type: 'table', columns, data: [{ ssn: '123-45-6789', city: 'Warsaw' }] },
      { id: 'remote', type: 'table', columns, data: { source: 'people' } },
      button,
    );
    const { store } = storeWith(
      tables,
      [
        handler('button', {
          onAction: (ctx) =>
            ctx.dispatch({
              ...click,
              componentId: 'inline',
              payload: {
                rows: [
                  ['123-45-6789', 'Warsaw'],
                  ['987-65-4321', 'Gdynia'],
                ],
              },
            }),
        }),
      ],
      { dataSources: { people: [{ ssn: '987-65-4321', city: 'Gdynia' }] } },
    );
    await store.resolveAllData();
    store.dispatch(click);

    const text = JSON.stringify(store.getEventLog().entries().at(-1));
    expect(text).toContain('Warsaw');
    expect(text).toContain('Gdynia');
    expect(text).not.toContain('123-45-6789');
    expect(text).not.toContain('987-65-4321');
  });

  it.each([
    ['JSON', 'Main St 5\n"00-001" Warsaw', (v: string) => JSON.stringify({ body: v })],
    ['a URL', 'jan+x@example.com', (v: string) => `https://a.b/?e=${encodeURIComponent(v)}`],
    ['a query', 'Jan Kowalski', (v: string) => new URLSearchParams({ v }).toString()],
    ['another case', 'Jan Kowalski', (v: string) => v.toUpperCase()],
  ])('redacts a value encoded as %s', (_name, value, encode) => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) =>
          ctx.dispatch(setField('my-button', 'sent', encode(ctx.getState().email as string))),
      }),
    ]);
    store.dispatch(setField('f', 'email', value));

    store.dispatch(click);

    expect(store.getEventLog().entries()[2]).toMatchObject({
      redacted: true,
      payload: { value: hashValue(encode(value)) },
    });
  });

  it.each([
    ['tasklist', { items: [{ id: 'one', text: secret }] }],
    ['approval-gate', { title: secret }],
    ['form', { fields: [{ name: 'x', type: 'text', label: secret }] }],
    ['patient-card', { patient: secret }],
  ])('redacts the content of a sensitive %s', (type, content) => {
    const { store } = storeWith(makeAst({ id: 's', type, sensitive: true, ...content }, button), [
      handler(type, {
        initialize: (ctx) => {
          ctx.dispatch({ ...click, payload: { copy: `about ${secret}` } });
          return initialized({});
        },
      }),
    ]);

    expect(store.getEventLog().entries()[0]).toMatchObject({
      componentId: 'my-button',
      redacted: true,
      payload: { actionId: 'go', payload: { copy: hashValue(`about ${secret}`) } },
    });
  });

  it('redacts the option labels of a sensitive field, inline and from a data source', async () => {
    const select = { type: 'select', sensitive: true };
    const { store } = storeWith(
      makeAst(
        form(
          'f',
          { ...select, name: 'inline', options: [{ label: 'HIV positive', value: 'a' }] },
          { ...select, name: 'remote', options: { source: 'diagnoses' } },
        ),
        button,
      ),
      [
        handler('button', {
          onAction: (ctx) =>
            ctx.dispatch({ ...click, payload: ['HIV positive', 'Hepatitis', 'ok'] }),
        }),
      ],
      { dataSources: { diagnoses: [{ label: 'Hepatitis', value: 'b' }] } },
    );
    await store.resolveAllData();

    store.dispatch(click);

    expect(store.getEventLog().entries().at(-1)?.payload.payload).toEqual([
      hashValue('HIV positive'),
      hashValue('Hepatitis'),
      'ok',
    ]);
  });

  it.each(['A+', 'O-', '4/5', '-1'])('redacts the short value %s inside other text', (value) => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) => ctx.dispatch({ ...click, payload: `value: ${value} end` }),
      }),
    ]);
    store.dispatch(setField('f', 'email', value));

    store.dispatch(click);

    expect(store.getEventLog().entries()[2].payload.payload).toMatch(/^redacted:/);
  });

  it('redacts the default of a sensitive field that initialize copies', () => {
    const ast = makeAst(
      form('f', { name: 'ssn', sensitive: true, defaultValue: secret }, { name: 'contact' }),
      button,
    );
    const { store } = storeWith(
      ast,
      [
        handler('form', {
          initialize: (ctx) => {
            ctx.dispatch({ ...click, payload: { copy: secret } });
            return initialized({ contact: secret });
          },
        }),
      ],
      { initialState: { f: { ssn: 'other' } } },
    );

    store.dispatch(setField('f', 'contact', secret));

    expect(store.getEventLog().size()).toBe(2);
    expect(logged(store)).not.toContain(secret);
  });

  it('redacts a short value inside other text as a word only', () => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) => ctx.dispatch({ ...click, payload: ['CVV 123', 'order-91234'] }),
      }),
    ]);
    store.dispatch(setField('f', 'email', '123'));

    store.dispatch(click);

    expect(store.getEventLog().entries()[2].payload.payload).toEqual([
      hashValue('CVV 123'),
      'order-91234',
    ]);
  });

  it('keeps redacting a field a handler copied a sensitive value into', () => {
    const copyInto = handler('button', {
      initialize: (ctx) => initialized({ copy: ctx.getState().email }),
      onAction: (ctx) => ctx.dispatch(setField('g', 'contact', ctx.getState().email)),
    });
    const { store } = storeWith(
      makeAst(
        form('f', { name: 'email', sensitive: true, defaultValue: secret }),
        form('g', { name: 'contact' }),
        button,
      ),
      [copyInto],
    );
    store.dispatch(click);

    store.dispatch(setField('g', 'contact', `${secret}.pl`));
    store.dispatch(setField('g', 'contact', 'new@x.pl'));
    store.dispatch(setField('my-button', 'copy', 'new@x.pl'));

    expect(logged(store)).not.toContain(secret);
    expect(logged(store)).not.toContain('new@x.pl');
  });

  it('keeps redacting a field a handler copied a sensitive file into', () => {
    const file = new File(['x'], 'hiv-results.pdf');
    const { store } = storeWith(
      makeAst(
        form('f', { name: 'doc', type: 'file', sensitive: true }),
        form('g', { name: 'att', type: 'file' }),
        button,
      ),
      [
        handler('button', {
          onAction: (ctx) => ctx.dispatch(setField('g', 'att', ctx.getState().doc)),
        }),
      ],
    );
    store.dispatch(setField('f', 'doc', [file]));
    store.dispatch(click);

    store.dispatch(setField('g', 'att', [file, new File(['y'], 'holiday.png')]));

    expect(store.getEventLog().size()).toBe(4);
    expect(logged(store)).not.toContain('hiv-results');
  });

  it('does not take a short number for a copy', () => {
    const { store } = storeWith(
      makeAst(form('f', { name: 'n', sensitive: true, defaultValue: 0 }), button),
      [handler('button', { initialize: () => initialized({ page: 0 }) })],
    );

    store.dispatch(setField('my-button', 'page', 2));

    expect(store.getEventLog().entries()[0]).toMatchObject({
      redacted: false,
      payload: { value: 2 },
    });
  });

  it('logs an approval by a subscriber as a host action, also inside a hook', () => {
    const { store } = storeWith(
      makeAst(contact, button, { id: 'gate', type: 'approval-gate', title: 'T' }),
      [handler('button', { onAction: (ctx) => ctx.dispatch(setField('my-button', 'x', 1)) })],
    );
    store.dispatch(setField('f', 'email', secret));
    store
      .getEventBus()
      .on('FIELD_CHANGED', () =>
        store.dispatch({ type: 'APPROVAL_GRANTED', componentId: 'gate', actor: { id: secret } }),
      );

    store.dispatch(click);

    expect(store.getEventLog().entries().at(-1)).toMatchObject({
      eventType: 'approval_granted',
      actor: { id: secret },
    });
  });

  it('redacts a short value copied with its spaces', () => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) => ctx.dispatch(setField('my-button', 'copy', ctx.getState().email)),
      }),
    ]);
    store.dispatch(setField('f', 'email', '12 '));

    store.dispatch(click);

    expect(store.getEventLog().entries()[2].payload.value).toBe(hashValue('12 '));
  });

  it('logs who approved a sensitive gate every time', () => {
    const { store } = storeWith(
      makeAst({ id: 'gate', type: 'approval-gate', title: 'T', sensitive: true }),
      [],
    );
    const approve = {
      type: 'APPROVAL_GRANTED',
      componentId: 'gate',
      actor: { id: 'jan' },
    } as const;

    store.dispatch(approve);
    store.dispatch(approve);

    expect(
      store
        .getEventLog()
        .entries()
        .map((e) => [e.actor?.id, e.redacted]),
    ).toEqual([
      ['jan', true],
      ['jan', true],
    ]);
  });

  it('accepts cyclic initial values on a sensitive component', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const { store, errors } = storeWith(makeAst({ ...button, sensitive: true }), [
      handler('button', { initialize: () => initialized({ cyclic }) }),
    ]);

    expect(store.getComponentState('my-button')?.values.cyclic).toBe(cyclic);
    expect(errors).toEqual([]);
  });

  it('leaves actions without sensitive content readable', () => {
    const { store } = storeWith(makeAst(contact, button), [
      handler('button', {
        onAction: (ctx) => ctx.dispatch(setField('my-button', 'status', 'done')),
      }),
    ]);

    store.dispatch(click);

    expect(store.getEventLog().entries()[1]).toMatchObject({
      redacted: false,
      payload: { field: 'status', value: 'done' },
    });
  });
});
