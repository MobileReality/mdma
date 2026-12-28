import type {
  AttachableDefinition,
  MdmaRoot,
  Policy,
  StoreAction,
} from '@mobile-reality/mdma-spec';
import { describe, expect, it, vi } from 'vitest';
import {
  type AttachableHandler,
  AttachableRegistry,
  type DocumentStoreOptions,
  type PolicyViolation,
  createDefaultPolicy,
  createDocumentStore,
  hashValue,
} from '../src/index.js';

const hook = { id: 'hook', type: 'webhook', url: 'https://example.com', trigger: 'go' };
const button = { id: 'btn', type: 'button', text: 'Send', onAction: 'send_email' };
const contact = {
  id: 'contact',
  type: 'form',
  fields: [
    { name: 'email', type: 'email', label: 'Email', sensitive: true },
    { name: 'city', type: 'text', label: 'City' },
  ],
};
const gate = { id: 'gate', type: 'approval-gate', title: 'Ship it' };

const denyWebhooks: Policy = {
  version: 1,
  rules: [
    { action: 'webhook_call', environments: ['preview'], effect: 'deny', reason: 'No webhooks' },
  ],
  defaultEffect: 'allow',
};
const denyEverything: Policy = { version: 1, rules: [], defaultEffect: 'deny' };

const trigger: StoreAction = {
  type: 'INTEGRATION_CALLED',
  componentId: 'hook',
  integrationId: 'webhook',
  result: { status: 'triggered' },
};

function click(actionId: string): StoreAction {
  return { type: 'ACTION_TRIGGERED', componentId: 'btn', actionId };
}

function deny(action: string): Policy {
  return {
    version: 1,
    rules: [{ action, environments: ['preview'], effect: 'deny' }],
    defaultEffect: 'allow',
  };
}

function makeAst(...components: Array<Record<string, unknown>>): MdmaRoot {
  return {
    type: 'root',
    children: components.map((component) => ({ type: 'mdmaBlock', rawYaml: '', component })),
  } as unknown as MdmaRoot;
}

function setup(
  options: DocumentStoreOptions,
  components: Array<Record<string, unknown>> = [hook, button, contact, gate],
) {
  const violations: PolicyViolation[] = [];
  const store = createDocumentStore(makeAst(...components), {
    onPolicyViolation: (violation) => violations.push(violation),
    ...options,
  });
  const emitted: StoreAction[] = [];
  store.getEventBus().onAny((action) => emitted.push(action));
  const loggedTypes = () =>
    store
      .getEventLog()
      .entries()
      .map((entry) => entry.eventType);
  return { store, violations, emitted, loggedTypes };
}

function registryWith(type: string, hooks: Omit<AttachableHandler, 'definition'>) {
  const registry = new AttachableRegistry();
  const schema = {} as AttachableDefinition['schema'];
  registry.register({ definition: { type, schema, description: type, version: '1' }, ...hooks });
  return registry;
}

describe('a webhook trigger denied by an explicit policy', () => {
  it('is only logged as policy_violation', () => {
    const { store, emitted } = setup({ policy: denyWebhooks, environment: 'preview' });
    const before = structuredClone(store.getState());

    store.dispatch(trigger);

    expect(emitted).toEqual([]);
    expect(store.getState()).toEqual(before);
    expect(store.getEventLog().entries()).toMatchObject([
      {
        eventType: 'policy_violation',
        componentId: 'hook',
        redacted: false,
        payload: {
          policyAction: 'webhook_call',
          deniedAction: 'INTEGRATION_CALLED',
          reason: 'No webhooks',
          integrationId: 'webhook',
          result: { status: 'triggered' },
        },
      },
    ]);
  });

  it('is reported to the host and wakes subscribers of the store', () => {
    const { store, violations } = setup({ policy: denyWebhooks });
    const sizes: number[] = [];
    store.subscribe(() => sizes.push(store.getEventLog().size()));

    store.dispatch(trigger);

    expect(violations).toEqual([
      {
        action: trigger,
        policyAction: 'webhook_call',
        rule: denyWebhooks.rules[0],
        reason: 'No webhooks',
      },
    ]);
    expect(sizes).toEqual([1]);
  });

  it('can be recognized before it is dispatched, without a trace', () => {
    const { store, violations } = setup({ policy: denyWebhooks });

    expect(store.checkPolicy(trigger)).toMatchObject({ policyAction: 'webhook_call' });
    expect(store.checkPolicy(click('go'))).toBeUndefined();

    expect(violations).toEqual([]);
    expect(store.getEventLog().size()).toBe(0);
  });

  it('is applied in an environment the rule does not name', () => {
    const { store, violations, emitted } = setup({
      policy: denyWebhooks,
      environment: 'production',
    });

    store.dispatch(trigger);

    expect(emitted).toEqual([trigger]);
    expect(violations).toEqual([]);
  });
});

describe('stores without an explicit policy', () => {
  it('apply what the default policy denies', () => {
    const { store, violations, emitted, loggedTypes } = setup({});

    store.dispatch(trigger);
    store.dispatch(click('send_email'));

    expect(store.checkPolicy(trigger)).toBeUndefined();
    expect(store.getPolicyEngine().evaluate('webhook_call').allowed).toBe(false);
    expect(emitted).toHaveLength(2);
    expect(loggedTypes()).toEqual(['integration_called', 'action_triggered']);
    expect(violations).toEqual([]);
  });

  it('enforce the default policy once the host passes it', () => {
    const { store, emitted } = setup({ policy: createDefaultPolicy() });

    store.dispatch(trigger);

    expect(emitted).toEqual([]);
  });
});

describe('policy action names', () => {
  it.each(['send_email', 'notify-backend'])(
    'match the action ID and the integration ID "%s"',
    (name) => {
      const { store, emitted, violations } = setup({ policy: deny(name) });

      store.dispatch(click(name));
      store.dispatch({ ...trigger, integrationId: name });
      store.dispatch(click('other'));
      store.dispatch(trigger);

      expect(violations.map(({ policyAction }) => policyAction)).toEqual([name, name]);
      expect(emitted).toEqual([click('other'), trigger]);
    },
  );
});

describe("defaultEffect: 'deny'", () => {
  it('leaves fields, rendering, approvals and unnamed actions alone', () => {
    const { store, violations } = setup({ policy: denyEverything });
    const actor = { id: 'jan' };

    store.dispatch({
      type: 'FIELD_CHANGED',
      componentId: 'contact',
      field: 'city',
      value: 'Warsaw',
    });
    store.dispatch({ type: 'COMPONENT_RENDERED', componentId: 'contact' });
    store.dispatch({ type: 'APPROVAL_GRANTED', componentId: 'gate', actor });
    expect(store.getComponentState('gate')?.values.status).toBe('approved');
    store.dispatch({ type: 'APPROVAL_DENIED', componentId: 'gate', actor, reason: 'no' });
    store.dispatch(click('submit'));

    expect(violations).toEqual([]);
    expect(store.getComponentState('contact')?.values.city).toBe('Warsaw');
    expect(store.getComponentState('gate')?.values.status).toBe('denied');
  });

  it('denies an action that a rule allows only in another environment', () => {
    const policy: Policy = {
      ...denyEverything,
      rules: [{ action: 'send_email', environments: ['production'], effect: 'allow' }],
    };
    const preview = setup({ policy, environment: 'preview' });
    const production = setup({ policy, environment: 'production' });

    preview.store.dispatch(click('send_email'));
    production.store.dispatch(click('send_email'));

    expect(preview.emitted).toEqual([]);
    expect(preview.loggedTypes()).toEqual(['policy_violation']);
    expect(production.emitted).toEqual([click('send_email')]);
  });

  it('denies integrations that no rule allows', () => {
    const policy: Policy = {
      ...denyEverything,
      rules: [{ action: 'crm', environments: ['preview'], effect: 'allow' }],
    };
    const { store, emitted, violations } = setup({ policy });
    const crm = { ...trigger, integrationId: 'crm' };

    store.dispatch(crm);
    store.dispatch(trigger);

    expect(emitted).toEqual([crm]);
    expect(violations).toMatchObject([{ policyAction: 'webhook_call', rule: undefined }]);
  });
});

describe('handlers', () => {
  it('do not run for a denied action', () => {
    const onAction = vi.fn();
    const registry = registryWith('button', { onAction });
    const { store } = setup({ policy: deny('send_email'), registry });

    store.dispatch(click('send_email'));
    store.dispatch(click('other'));

    expect(onAction).toHaveBeenCalledOnce();
    expect(onAction.mock.calls[0][1]).toBe('other');
  });

  it('cannot dispatch a denied action, also while they initialize', () => {
    const registry = registryWith('button', {
      initialize: (ctx) => {
        ctx.dispatch(trigger);
        return {
          id: 'btn',
          type: 'button',
          values: {},
          errors: [],
          touched: false,
          visible: true,
          disabled: false,
        };
      },
      onAction: (ctx) => ctx.dispatch(trigger),
    });
    const { store, violations, emitted, loggedTypes } = setup({ policy: denyWebhooks, registry });
    expect(loggedTypes()).toEqual(['policy_violation']);

    store.dispatch(click('go'));

    expect(emitted).toEqual([click('go')]);
    expect(loggedTypes()).toEqual(['policy_violation', 'action_triggered', 'policy_violation']);
    expect(violations).toHaveLength(2);
  });
});

describe('redaction of policy_violation entries', () => {
  const secret = 'jan@example.com';

  it('hashes values a handler copied from a sensitive field', () => {
    const registry = registryWith('button', {
      onAction: (ctx) =>
        ctx.dispatch({ ...trigger, result: { note: `Sent to ${ctx.getState().email}` } }),
    });
    const { store } = setup({ policy: denyWebhooks, registry });
    store.dispatch({
      type: 'FIELD_CHANGED',
      componentId: 'contact',
      field: 'email',
      value: secret,
    });

    store.dispatch(click('go'));

    const entries = store.getEventLog().entries();
    expect(entries.at(-1)).toMatchObject({ eventType: 'policy_violation', redacted: true });
    expect(JSON.stringify(entries)).not.toContain(secret);
  });

  it.each([
    ['with a registry', registryWith('button', {})],
    ['without a registry', undefined],
  ])('hashes everything about a sensitive component %s', (_name, registry) => {
    const { store } = setup({ policy: deny('send_email'), registry }, [
      { ...button, sensitive: true },
    ]);

    store.dispatch(click('send_email'));
    store.dispatch({ ...trigger, componentId: 'btn', integrationId: 'send_email', result: secret });

    const [clicked, integration] = store.getEventLog().entries();
    expect(clicked).toMatchObject({
      eventType: 'policy_violation',
      redacted: true,
      payload: { actionId: hashValue('send_email') },
    });
    expect(integration.payload.result).toBe(hashValue(secret));
  });
});
