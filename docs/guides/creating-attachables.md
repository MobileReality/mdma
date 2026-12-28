# Creating Custom Attachable Handlers

Attachable handlers define how MDMA component types initialize, process actions, and respond to state changes. MDMA ships with 7 built-in interactive handlers (plus display-only renderers for chart and thinking), but you can create custom ones for domain-specific needs.

## Overview

An attachable handler implements the `AttachableHandler` interface from `@mobile-reality/mdma-runtime`:

```typescript
interface AttachableHandler<TProps = unknown> {
  definition: AttachableDefinition<TProps>;
  initialize?: (ctx: AttachableContext, props: TProps) => ComponentState;
  onAction?: (ctx: AttachableContext, actionId: string, payload: unknown) => Promise<void> | void;
  onStateChange?: (ctx: AttachableContext, newState: ComponentState) => void;
}
```

Where `AttachableDefinition` declares metadata:

```typescript
interface AttachableDefinition<TProps = unknown> {
  type: string;       // Component type name used in MDMA blocks
  schema: ZodType;    // Zod schema for validation
  description: string;
  version: string;
}
```

## Two Ways to Extend MDMA

There are two extensibility paths, and the right one depends on **who authors the block**.

| | Custom **type** (this guide) | Custom **envelope** (`type: custom`) |
|---|---|---|
| Block looks like | `type: timer` -- a brand-new type name | `type: custom` + `name: timer` |
| Schema shape | You define the whole component schema | Fixed envelope (`id`/`name`/`props`/`actions`); you define only `props` |
| Parser without your schema | Fails -- unknown type | Passes -- envelope is part of the spec |
| LLM can author it | No -- not in the spec the prompt describes | Yes -- if you list it in the prompt's custom-component catalog |
| Best for | Host-authored blocks in a closed system | Agent-authored blocks, or shipping a variant to other hosts |

Pick the **custom type** path when your host builds documents itself and you want the block to feel first-class. Pick the **custom envelope** when a model needs to author the block, because only the envelope is in the spec every prompt already teaches -- a model cannot invent `type: timer`, but it can fill in `type: custom` with `name: timer` once `timer` appears in the catalog you pass to `buildSystemPrompt({ customComponents })`.

The two are not exclusive. The envelope's `props` are validated by exactly the same `customSchemas` map described in [step 4](#4-register-the-schema-for-parsing), so a schema written for one path is reusable by the other, and `registerCustomComponent()` from `@mobile-reality/mdma-runtime` registers an envelope variant's handler and schema together.

See the [`custom` entry in the component catalog](../reference/component-catalog.md#custom) for the envelope's full shape and host-registration steps.

## Handler Directory Structure

A custom handler lives in its own directory with a `package.json`:

```
my-component/
  handler.ts
  package.json
```

## Step-by-Step: Building a Timer Component

Let's build a countdown timer component that starts when triggered and fires an action when it expires.

### 1. Define the Schema

Create the Zod schema by extending `ComponentBaseSchema`:

```typescript
// timer/schema.ts
import { z } from 'zod';
import { ComponentBaseSchema } from '@mobile-reality/mdma-spec';

export const TimerComponentSchema = ComponentBaseSchema.extend({
  type: z.literal('timer'),
  durationSeconds: z.number().int().positive(),
  onExpire: z.string().optional().describe('Action ID triggered when timer reaches zero'),
  autoStart: z.boolean().default(false),
});

export type TimerComponent = z.infer<typeof TimerComponentSchema>;
```

### 2. Implement the Handler

```typescript
// timer/timer-handler.ts
import { TimerComponentSchema } from './schema.js';
import type {
  AttachableHandler,
  ComponentState,
  AttachableContext,
} from '@mobile-reality/mdma-runtime';

export const timerHandler: AttachableHandler = {
  definition: {
    type: 'timer',
    schema: TimerComponentSchema,
    description: 'Countdown timer that triggers an action on expiry',
    version: '0.1.0',
  },

  initialize(_ctx: AttachableContext, props: unknown): ComponentState {
    const timer = TimerComponentSchema.parse(props);
    return {
      id: timer.id,
      type: 'timer',
      values: {
        remaining: timer.durationSeconds,
        status: timer.autoStart ? 'running' : 'idle',
      },
      errors: [],
      touched: false,
      visible: true,
      disabled: false,
    };
  },

  async onAction(ctx: AttachableContext, actionId: string) {
    switch (actionId) {
      case 'start':
        ctx.dispatch({
          type: 'ACTION_TRIGGERED',
          componentId: ctx.componentId,
          actionId: 'timer-started',
        });
        break;

      case 'expire':
        ctx.dispatch({
          type: 'ACTION_TRIGGERED',
          componentId: ctx.componentId,
          actionId: 'timer-expired',
        });
        break;

      case 'reset':
        ctx.dispatch({
          type: 'ACTION_TRIGGERED',
          componentId: ctx.componentId,
          actionId: 'timer-reset',
        });
        break;
    }
  },
};
```

### 3. Register the Handler

Register your handler alongside the core handlers:

```typescript
import { AttachableRegistry } from '@mobile-reality/mdma-runtime';
import { registerAllCoreAttachables } from '@mobile-reality/mdma-attachables-core';
import { timerHandler } from './timer/timer-handler.js';

const registry = new AttachableRegistry();
registerAllCoreAttachables(registry);
registry.register(timerHandler);

// Pass to document store
const store = createDocumentStore(ast, { registry });
```

### 4. Register the Schema for Parsing

To validate your custom component during parsing, pass the schema to the remark plugin:

```typescript
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { remarkMdma } from '@mobile-reality/mdma-parser';
import { TimerComponentSchema } from './timer/schema.js';

const customSchemas = new Map([
  ['timer', TimerComponentSchema],
]);

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMdma, { customSchemas });
```

### 5. Use in a Document

Now you can use the custom component in MDMA documents:

```mdma
id: sla-timer
type: timer
durationSeconds: 900
autoStart: true
onExpire: escalate-ticket
```

## Handler Lifecycle

1. **Parse time** -- The parser validates the YAML block against the schema (from `componentSchemaRegistry` or `customSchemas`). Invalid blocks produce lint errors.

2. **Store initialization** -- `createDocumentStore(ast, { registry })` calls `handler.initialize(ctx, props)` for each component and uses the returned `ComponentState` as its initial state. `updateAst` does the same for each component it adds, and leaves the state of existing components alone.

3. **Action dispatch** -- When an `ACTION_TRIGGERED` action targets the component, the handler's `onAction(ctx, actionId, payload)` runs. An action that `onAction` dispatches again with the same component and action ID goes to the event bus and the log, but not back to `onAction`. Other action types carry no action ID and do not reach `onAction`; to observe them, subscribe to `store.getEventBus()`.

4. **State change** -- After the component's values change (from any action, or because a data source no longer offers the selected option), `onStateChange(ctx, newState)` runs with a copy of the new state. An action that leaves the values as they were (compared by content) does not trigger it, except for the first `FIELD_CHANGED`, which marks the component as `touched`.

A `type: custom` block uses the handler registered under its `name`, and `initialize` receives the block's `props`. Every other block uses the handler registered under its `type`, and `initialize` receives the whole component.

### What `initialize` can set

- Values are layered: `initialState` passed to the store wins over defaults written in the document, which win over the values from `initialize`.
- `id` and `type` always come from the document. A handler can hide or disable a component, but cannot undo `visible: false` or `disabled: true` from the document.
- Initial values are component state, not bindings. `{{sla-timer.remaining}}` resolves only after a `FIELD_CHANGED` or `initialState` sets `remaining`.
- Actions dispatched inside `initialize` are applied once all components of the document exist.
- While a reply is streaming, `initialize` runs on the first version of the block that parses, so its props may still be incomplete. It does not run again when the rest arrives.

### Errors and nested dispatches

- **A handler that throws or rejects** does not undo or block anything: the action stays applied and logged, and subscribers are notified. If `initialize` fails, the component starts with the state it would have without a handler. Pass `onHandlerError` to receive the error (this includes a `PolicyViolationError` from `ctx.policy.enforce`). Without it, the store writes a `console.error` that names the component and the hook, and leaves out the message because it could quote user input.

  ```typescript
  const store = createDocumentStore(ast, {
    registry,
    onHandlerError: ({ componentId, hook, error }) => report(componentId, hook, error),
  });
  ```

- **A handler that dispatches** sees the update applied as soon as `ctx.dispatch` returns. An error thrown by a store subscriber or an event bus listener surfaces from `ctx.dispatch`, as it does from `store.dispatch`. If handlers keep triggering each other, the store stops calling them after 10 actions in a row, or after 1000 actions in one burst: further actions are still applied, but no handler runs for them, and `onHandlerError` receives a `HandlerChainLimitError`. The count of actions in a row continues across `await` and timers, so for repeated work dispatch from one loop or `setInterval` instead of letting each action trigger the next.
- **Use `ctx.dispatch`, not `store.dispatch`.** After an `await`, the store cannot tell a direct `store.dispatch` from an action of your app, so neither the limits above nor the redaction below apply to it.
- **After `store.dispose()`** no hook runs, and `ctx.dispatch` does nothing. `store.dispatch` still updates the state and the log.

### Audit log

Actions dispatched by a handler are logged like any other. Before logging, the store redacts sensitive fields at any depth, and any text that contains a value from a sensitive field or component, even if the handler put it under another key, JSON-escaped it or URL-encoded it. A field that received such a copy (other than a number of up to 3 digits) stays redacted in later `FIELD_CHANGED` actions, as long as the store lives. If you restore the copy through `initialState`, mark the field as `sensitive` in the document. For a sensitive component this covers its whole content, such as titles, labels and item texts. Values shorter than 4 characters are matched only as whole words, and booleans are not matched. The store cannot recognize a value a handler transformed in other ways (for example base64, or a part of it), so do not dispatch those. Every value a sensitive field had while the document was open counts, so unrelated text that happens to match, including an action ID, is redacted too.

## The AttachableContext

The `ctx` object passed to handler methods provides:

```typescript
interface AttachableContext {
  componentId: string;
  dispatch: (action: StoreAction) => void;
  getState: () => Record<string, unknown>;
  resolveBinding: (expr: string) => unknown;
  policy: { enforce: (action: string) => void };
}
```

- `dispatch` -- send actions to the document store
- `getState` -- read the current binding state
- `resolveBinding` -- resolve a `{{binding.expression}}`
- `policy.enforce` -- check policy before performing side effects (throws `PolicyViolationError` if denied). Without a `policy` option on the store it checks the default policy

## Policy Enforcement

The store cannot see what a handler does itself, so handlers that perform side effects (HTTP calls, email sends) should enforce policy before executing:

```typescript
async onAction(ctx: AttachableContext, actionId: string) {
  if (actionId === 'execute') {
    // Throws PolicyViolationError when the policy denies it (the default policy does in `preview`)
    ctx.policy.enforce('webhook_call');

    // Proceed with the actual call...
    ctx.dispatch({
      type: 'INTEGRATION_CALLED',
      componentId: ctx.componentId,
      integrationId: 'timer',
      result: { status: 'completed' },
    });
  }
}
```

A denial from `ctx.policy.enforce` goes to `onHandlerError`. It does not write a `policy_violation` entry, because no action was dispatched.

When the host passes a `policy` to the store, the store also checks what is dispatched, by `store.dispatch` and `ctx.dispatch` alike:

- `onAction` does not run for an `ACTION_TRIGGERED` whose `actionId` a rule denies.
- An `INTEGRATION_CALLED` that the policy denies is not applied. `ctx.dispatch` does not throw: the store logs a `policy_violation` and calls `onPolicyViolation`. The name checked is the `integrationId`, so the example above also needs `timer` to be allowed if the policy has `defaultEffect: 'deny'`.

See [Policies](../getting-started/concepts.md#policies) for the full mapping.

## Testing Handlers

Test handlers in isolation using Vitest:

```typescript
import { describe, it, expect } from 'vitest';
import { timerHandler } from './timer-handler.js';

describe('timerHandler', () => {
  it('initializes with correct default state', () => {
    const ctx = {
      componentId: 'test-timer',
      dispatch: () => {},
      getState: () => ({}),
      resolveBinding: () => undefined,
      policy: { enforce: () => {} },
    };

    const state = timerHandler.initialize!(ctx, {
      id: 'test-timer',
      type: 'timer',
      durationSeconds: 60,
      autoStart: false,
    });

    expect(state.id).toBe('test-timer');
    expect(state.values.remaining).toBe(60);
    expect(state.values.status).toBe('idle');
  });
});
```

## Adding a React Renderer

If using `@mobile-reality/mdma-renderer-react`, register a renderer component for your type:

```tsx
import type { MdmaBlockRendererProps } from '@mobile-reality/mdma-renderer-react';

function TimerRenderer({ component, componentState, dispatch }: MdmaBlockRendererProps) {
  const remaining = componentState?.values.remaining as number;

  return (
    <div>
      <h3>{component.label ?? 'Timer'}</h3>
      <p>Remaining: {remaining}s</p>
      <button onClick={() => dispatch({
        type: 'ACTION_TRIGGERED',
        componentId: component.id,
        actionId: 'start',
      })}>
        Start
      </button>
    </div>
  );
}

// Register with the renderer registry
import { RendererRegistry } from '@mobile-reality/mdma-renderer-react';
const renderers = new RendererRegistry();
renderers.register('timer', TimerRenderer);
```
