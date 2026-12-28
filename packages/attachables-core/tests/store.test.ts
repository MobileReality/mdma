import {
  AttachableRegistry,
  type DocumentStoreOptions,
  createDocumentStore,
} from '@mobile-reality/mdma-runtime';
import type { MdmaRoot } from '@mobile-reality/mdma-spec';
import { MdmaComponentSchema } from '@mobile-reality/mdma-spec';
import { describe, expect, it } from 'vitest';
import { registerAllCoreAttachables } from '../src/index.js';

const components = [
  {
    id: 'form',
    type: 'form',
    onSubmit: 'submit',
    fields: [
      { name: 'email', type: 'email', label: 'Email', sensitive: true },
      { name: 'city', type: 'text', label: 'City', defaultValue: 'Warsaw' },
      { name: 'agree', type: 'checkbox', label: 'Agree' },
      { name: 'note', type: 'text', label: 'Note', defaultValue: null },
    ],
  },
  { id: 'button', type: 'button', text: 'Go', onAction: 'go', visible: false, disabled: true },
  {
    id: 'tasks',
    type: 'tasklist',
    items: [
      { id: 'one', text: 'One' },
      { id: 'two', text: 'Two', checked: true },
    ],
  },
  { id: 'table', type: 'table', columns: [{ key: 'a', header: 'A' }], data: [{ a: 1 }] },
  { id: 'callout', type: 'callout', content: 'Hi', visible: '{{form.agree}}' },
  { id: 'gate', type: 'approval-gate', title: 'Approve' },
  { id: 'hook', type: 'webhook', url: 'https://example.com', trigger: 'go' },
];

const ast = {
  type: 'root',
  children: components.map((component) => ({
    type: 'mdmaBlock',
    rawYaml: '',
    component: MdmaComponentSchema.parse(component),
  })),
} as unknown as MdmaRoot;

function coreStore(options: DocumentStoreOptions = {}, document = ast) {
  const registry = new AttachableRegistry();
  registerAllCoreAttachables(registry);
  const errors: unknown[] = [];
  const store = createDocumentStore(document, {
    ...options,
    registry,
    onHandlerError: (info) => errors.push(info),
  });
  return { store, errors };
}

function snapshot(store: ReturnType<typeof createDocumentStore>) {
  return Object.fromEntries(
    [...store.getState().components].map(([id, { values, ...rest }]) => [id, { values, rest }]),
  );
}

describe('core handlers in a document store', () => {
  it('add only their own initial values to what the store sets', () => {
    const plain = createDocumentStore(ast);
    const { store, errors } = coreStore();
    const before = snapshot(plain);
    const after = snapshot(store);

    expect(errors).toEqual([]);
    expect(store.getBindings()).toEqual(plain.getBindings());
    expect(store.getEventLog().size()).toBe(0);
    for (const id of Object.keys(before)) expect(after[id].rest).toEqual(before[id].rest);
    expect(Object.fromEntries(Object.entries(after).map(([id, s]) => [id, s.values]))).toEqual({
      form: before.form.values,
      button: {},
      tasks: { one: false, two: true },
      table: { sortColumn: null, sortDirection: 'asc', page: 0 },
      callout: { dismissed: false },
      gate: { status: 'pending', approvals: [] },
      hook: { status: 'idle', lastResult: null },
    });
  });

  it('do not override initialState', () => {
    const { store } = coreStore({
      initialState: {
        form: { city: 'Gdynia' },
        tasks: { two: false },
        gate: { status: 'approved' },
      },
    });

    expect(store.getComponentState('form')?.values.city).toBe('Gdynia');
    expect(store.getComponentState('tasks')?.values).toEqual({ one: false, two: false });
    expect(store.getComponentState('gate')?.values.status).toBe('approved');
  });

  it('do not claim binding names when a snapshot of all values is restored', () => {
    const { children } = ast;
    const block = (component: object) =>
      ({ type: 'mdmaBlock', rawYaml: '', component }) as unknown as (typeof children)[number];
    const person = (extra: object = {}) =>
      block({
        id: 'person',
        type: 'form',
        onSubmit: 's',
        fields: [{ name: 'status', type: 'text', label: 'Status', ...extra }],
      });
    const gateFirst = { ...ast, children: [...children, person()] };
    const live = coreStore({}, gateFirst).store;
    live.dispatch({
      type: 'FIELD_CHANGED',
      componentId: 'person',
      field: 'status',
      value: 'married',
    });
    const initialState = Object.fromEntries(
      [...live.getState().components].map(([id, { values }]) => [id, values]),
    );

    const restored = coreStore({ initialState }, gateFirst).store;
    const streamed = coreStore({ initialState }).store;
    expect(streamed.resolveBinding('{{status}}')).toBe('pending');
    streamed.updateAst(gateFirst);
    const { person: _person, ...others } = initialState;
    const withDefault = coreStore({ initialState: others }).store;
    withDefault.updateAst({ ...ast, children: [...children, person({ defaultValue: 'single' })] });

    expect(restored.resolveBinding('{{status}}')).toBe('married');
    expect(streamed.resolveBinding('{{status}}')).toBe('married');
    expect(withDefault.resolveBinding('{{status}}')).toBe('single');
  });

  it('log the same events as a store without a registry', () => {
    const plain = createDocumentStore(ast);
    const { store } = coreStore();
    for (const target of [plain, store]) {
      target.dispatch({
        type: 'FIELD_CHANGED',
        componentId: 'form',
        field: 'email',
        value: 'jan@example.com',
      });
      target.dispatch({ type: 'ACTION_TRIGGERED', componentId: 'form', actionId: 'submit' });
      target.dispatch({ type: 'APPROVAL_GRANTED', componentId: 'gate', actor: { id: 'u' } });
    }
    const events = (target: typeof store) =>
      target
        .getEventLog()
        .entries()
        .map(({ eventType, componentId, payload, redacted, actor }) => ({
          eventType,
          componentId,
          payload,
          redacted,
          actor,
        }));

    expect(events(store)).toEqual(events(plain));
  });
});
