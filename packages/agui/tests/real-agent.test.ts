import { HttpAgent } from '@ag-ui/client';
import { describe, expect, it, vi } from 'vitest';
import {
  type MdmaAgentBridge,
  type MdmaAgentBridgeOptions,
  createMdmaAgentBridge,
} from '../src/bridge.js';

type WireEvent = { type: string; [field: string]: unknown };
/** One scripted moment of a run: an event to send, or a promise to wait for before the next one. */
type RunStep = WireEvent | Promise<void>;

const APPROVAL_DOC = [
  'Please review the deploy.',
  '',
  '```mdma',
  'id: gate1',
  'type: approval-gate',
  'title: Approve production deploy',
  '```',
  '',
].join('\n');

const FORM_DOC = [
  '```mdma',
  'id: form1',
  'type: form',
  'fields:',
  '  - name: email',
  '    type: email',
  '    label: Email',
  'onSubmit: submit-form1',
  '```',
  '',
].join('\n');

const MULTI_DOC = `${APPROVAL_DOC}\n${FORM_DOC}`;

const RUN_FINISHED: WireEvent = { type: 'RUN_FINISHED', threadId: 'thread', runId: 'run' };

function streamSteps(steps: RunStep[], signal?: AbortSignal | null): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      signal?.addEventListener('abort', () => controller.error(signal.reason));
      for (const step of steps) {
        if (step instanceof Promise) await step;
        else if (!signal?.aborted) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(step)}\n\n`));
        }
      }
      if (!signal?.aborted) controller.close();
    },
  });
}

/** A real `HttpAgent` whose server answers each run with the next scripted event list. */
function scriptedAgent(...runs: RunStep[][]) {
  const requests: Record<string, unknown>[] = [];
  const agent = new HttpAgent({
    url: 'http://agent.test',
    threadId: 'thread',
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const steps = [
        { type: 'RUN_STARTED', threadId: 'thread', runId: 'run' },
        ...(runs.shift() ?? [RUN_FINISHED]),
      ];
      return new Response(streamSteps(steps, init?.signal), {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  });
  return { agent, requests };
}

function parkedOn(...interrupts: { id: string; [field: string]: unknown }[]): WireEvent {
  return {
    ...RUN_FINISHED,
    outcome: {
      type: 'interrupt',
      interrupts: interrupts.map((interrupt) => ({ reason: 'input required', ...interrupt })),
    },
  };
}

/** Park a real agent on the given interrupts, with `gate1` and `form1` rendered. */
async function parkOn(
  interrupts: { id: string; [field: string]: unknown }[],
  { runs = [], ...options }: MdmaAgentBridgeOptions & { runs?: RunStep[][] } = {},
) {
  const { agent, requests } = scriptedAgent(
    [...streamedText('m1', MULTI_DOC), parkedOn(...interrupts)],
    ...runs,
  );
  const bridge = createMdmaAgentBridge(agent, options);
  await agent.runAgent();
  await bridge.flush();
  const { store } = bridge.documents.get('m1')!;
  return {
    agent,
    requests,
    bridge,
    waitingIds: () => bridge.interrupts.map((i) => i.id),
    approve: (actor: string, messageId = 'm1') =>
      bridge.documents.get(messageId)!.store.dispatch({
        type: 'APPROVAL_GRANTED',
        componentId: 'gate1',
        actor: { id: actor },
      }),
    submit: (email: string, messageId?: string) =>
      (messageId ? bridge.documents.get(messageId)!.store : store).dispatch({
        type: 'ACTION_TRIGGERED',
        componentId: 'form1',
        actionId: 'submit-form1',
        payload: { email },
      }),
  };
}

/**
 * Let everything already started finish. The bridge and the client hand over through chained timers,
 * so this counts event-loop turns: a fixed delay runs out first on a slow machine.
 */
async function settle() {
  for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setTimeout(resolve, 1));
}

/** A pause in a scripted run, held until the test calls `resume`. */
function pause() {
  let resume = () => {};
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  return { paused, resume };
}

const userMessages = (agent: HttpAgent) =>
  agent.messages.filter((message) => message.role === 'user');

const gateEntry = (interruptId: string, actor: string) => ({
  interruptId,
  status: 'resolved',
  payload: { kind: 'approval', decision: 'granted', componentId: 'gate1', actor: { id: actor } },
});
const formEntry = (interruptId: string, email: string) => ({
  interruptId,
  status: 'resolved',
  payload: {
    kind: 'action',
    componentId: 'form1',
    actionId: 'submit-form1',
    payload: { email },
  },
});

async function runOnce(events: WireEvent[], options: MdmaAgentBridgeOptions = {}) {
  const { agent } = scriptedAgent([...events, RUN_FINISHED]);
  const bridge = createMdmaAgentBridge(agent, options);
  await agent.runAgent();
  await bridge.flush();
  return bridge;
}

function streamedText(messageId: string, text: string): WireEvent[] {
  const middle = Math.floor(text.length / 2);
  return [
    { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text.slice(0, middle) },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text.slice(middle) },
    { type: 'TEXT_MESSAGE_END', messageId },
  ];
}

function toolCall(content: unknown): WireEvent[] {
  return [
    { type: 'TOOL_CALL_START', toolCallId: 't1', toolCallName: 'search' },
    { type: 'TOOL_CALL_ARGS', toolCallId: 't1', delta: '{"q":' },
    { type: 'TOOL_CALL_ARGS', toolCallId: 't1', delta: '"mdma"}' },
    { type: 'TOOL_CALL_END', toolCallId: 't1' },
    { type: 'TOOL_CALL_RESULT', messageId: 'r1', toolCallId: 't1', content, role: 'tool' },
  ];
}

describe('createMdmaAgentBridge with a real @ag-ui/client agent', () => {
  it('renders streamed text', async () => {
    const bridge = await runOnce(streamedText('m1', APPROVAL_DOC));

    const document = bridge.documents.get('m1');
    expect(document?.content).toBe(APPROVAL_DOC);
    expect(document?.source).toBe('text');
    expect(document?.store.getComponentState('gate1')?.type).toBe('approval-gate');
  });

  it('renders a CUSTOM mdma event', async () => {
    const bridge = await runOnce([
      { type: 'CUSTOM', name: 'mdma', value: { messageId: 'c1', markdown: FORM_DOC } },
    ]);

    expect(bridge.documents.get('c1')?.source).toBe('custom');
    expect(bridge.documents.get('c1')?.store.getComponentState('form1')?.type).toBe('form');
  });

  it('tracks a tool call through to a string result', async () => {
    const seen: string[] = [];
    const bridge = await runOnce(toolCall('3 results'), {
      onActivity: (item) => seen.push(`${item.status}:${item.detail}`),
    });

    expect(seen).toContain('running:{"q":"mdma"}');
    expect(bridge.activity).toEqual([
      { id: 'tool:t1', kind: 'tool', label: 'search', status: 'done', detail: '3 results' },
    ]);
  });

  it('flattens a content-parts tool result to a string', async () => {
    const bridge = await runOnce(
      toolCall([
        { type: 'text', text: '3 results' },
        { type: 'image', source: { type: 'data', value: 'aGk=', mimeType: 'image/png' } },
        { type: 'text', text: 'see chart' },
      ]),
    );

    expect(bridge.activity[0]).toMatchObject({
      status: 'done',
      detail: '3 results\n[image]\nsee chart',
    });
  });

  it('tracks steps and reasoning', async () => {
    const bridge = await runOnce([
      { type: 'STEP_STARTED', stepName: 'plan' },
      { type: 'REASONING_START', messageId: 'think' },
      { type: 'REASONING_MESSAGE_START', messageId: 'think', role: 'reasoning' },
      { type: 'REASONING_MESSAGE_CONTENT', messageId: 'think', delta: 'check ' },
      { type: 'REASONING_MESSAGE_CONTENT', messageId: 'think', delta: 'the docs' },
      { type: 'REASONING_MESSAGE_END', messageId: 'think' },
      { type: 'REASONING_END', messageId: 'think' },
      { type: 'STEP_FINISHED', stepName: 'plan' },
    ]);

    expect(bridge.activity).toMatchObject([
      { kind: 'step', label: 'plan', status: 'done' },
      { kind: 'reasoning', status: 'done', detail: 'check the docs' },
    ]);
  });

  it('hydrates a document from a state snapshot and delta', async () => {
    const bridge = await runOnce([
      { type: 'STATE_SNAPSHOT', snapshot: { form1: { email: 'old@example.com' } } },
      {
        type: 'STATE_DELTA',
        delta: [{ op: 'replace', path: '/form1/email', value: 'new@example.com' }],
      },
      ...streamedText('m1', FORM_DOC),
    ]);

    expect(bridge.state).toEqual({ form1: { email: 'new@example.com' } });
    expect(bridge.documents.get('m1')?.store.getComponentState('form1')?.values.email).toBe(
      'new@example.com',
    );
  });

  it('flushes the buffered document when the run errors mid-message', async () => {
    const [fenceStart, fenceBody] = [FORM_DOC.slice(0, 8), FORM_DOC.slice(8)];
    const { agent } = scriptedAgent([
      { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: fenceStart },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: fenceBody },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Unfinished tail' },
      { type: 'RUN_ERROR', message: 'model unavailable' },
    ]);
    const bridge = createMdmaAgentBridge(agent, { throttleMs: 60_000 });
    await agent.runAgent().catch(() => undefined);

    await vi.waitFor(() =>
      expect(bridge.documents.get('m1')?.store.getComponentState('form1')).toBeDefined(),
    );
    bridge.dispose();
  });

  it('resumes the parked run with the user decision', async () => {
    const { agent, requests } = scriptedAgent([
      ...streamedText('m1', APPROVAL_DOC),
      {
        ...RUN_FINISHED,
        outcome: { type: 'interrupt', interrupts: [{ id: 'gate1', reason: 'approval required' }] },
      },
    ]);
    const bridge = createMdmaAgentBridge(agent);
    await agent.runAgent();
    await bridge.flush();
    expect(bridge.interrupts).toMatchObject([{ id: 'gate1' }]);

    bridge.documents.get('m1')?.store.dispatch({
      type: 'APPROVAL_GRANTED',
      componentId: 'gate1',
      actor: { id: 'ada' },
    });

    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].resume).toEqual([
      {
        interruptId: 'gate1',
        status: 'resolved',
        payload: {
          kind: 'approval',
          decision: 'granted',
          componentId: 'gate1',
          actor: { id: 'ada' },
        },
      },
    ]);
    expect(bridge.interrupts).toHaveLength(0);
  });
});

describe('a run parked on several interrupts', () => {
  const BOTH = [{ id: 'gate1' }, { id: 'form1' }];

  it('sends one resume carrying every decision', async () => {
    const seen: string[][] = [];
    const { requests, waitingIds, approve, submit } = await parkOn(BOTH, {
      onInterrupt: (waiting) => seen.push(waiting.map((i) => i.id)),
    });

    approve('ada');
    await settle();
    expect(requests).toHaveLength(1);
    expect(waitingIds()).toEqual(['form1']);

    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].resume).toEqual([
      gateEntry('gate1', 'ada'),
      formEntry('form1', 'ada@example.com'),
    ]);
    expect(seen).toEqual([['gate1', 'form1'], ['form1'], []]);
  });

  it('replaces an earlier decision instead of answering the last interrupt with it', async () => {
    const { requests, waitingIds, approve, submit } = await parkOn(BOTH);

    approve('ada');
    approve('bob');
    await settle();
    expect(requests).toHaveLength(1);
    expect(waitingIds()).toEqual(['form1']);

    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].resume).toEqual([
      gateEntry('gate1', 'bob'),
      formEntry('form1', 'ada@example.com'),
    ]);
  });

  it('keeps the later decision when onAction settles out of order', async () => {
    const { requests, approve, submit } = await parkOn(BOTH, {
      onAction: async (action) => {
        if (action.type === 'APPROVAL_GRANTED' && action.actor.id === 'slow') {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      },
    });

    approve('slow');
    approve('bob');
    await settle();
    submit('ada@example.com');
    await settle();
    expect(requests[1].resume).toContainEqual(gateEntry('gate1', 'bob'));
  });

  it('answers every interrupt that names the same component with one decision', async () => {
    const { requests, approve } = await parkOn([
      { id: 'a', metadata: { componentId: 'gate1' } },
      { id: 'b', metadata: { componentId: 'gate1' } },
    ]);

    approve('ada');
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].resume).toEqual([gateEntry('a', 'ada'), gateEntry('b', 'ada')]);
  });

  it('starts the next parked set without earlier decisions', async () => {
    const { agent, requests, waitingIds, approve, submit } = await parkOn(BOTH, {
      runs: [[parkedOn(...BOTH)]],
    });
    approve('ada');
    await settle();
    await agent.runAgent({
      resume: BOTH.map(({ id }) => ({ interruptId: id, status: 'cancelled' as const })),
    });
    expect(waitingIds()).toEqual(['gate1', 'form1']);

    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1']);
  });

  it('drops the set when another run finishes without interrupts', async () => {
    const { agent, waitingIds, approve } = await parkOn(BOTH);
    approve('ada');
    await settle();
    await agent.runAgent({
      resume: BOTH.map(({ id }) => ({ interruptId: id, status: 'cancelled' as const })),
    });
    expect(waitingIds()).toEqual([]);
  });

  it('keeps the decisions for a retry when the resumed run errors', async () => {
    const { requests, waitingIds, approve, submit } = await parkOn(BOTH, {
      runs: [[{ type: 'RUN_ERROR', message: 'model unavailable' }]],
    });
    approve('ada');
    submit('old@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1', 'form1']);

    submit('new@example.com');
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([
      gateEntry('gate1', 'ada'),
      formEntry('form1', 'new@example.com'),
    ]);
    expect(waitingIds()).toEqual([]);
  });

  it('retries a component that was matched as the last one waiting', async () => {
    const { requests, waitingIds, approve, submit } = await parkOn(
      [{ id: 'gate1' }, { id: 'opaque' }],
      { runs: [[{ type: 'RUN_ERROR', message: 'model unavailable' }]] },
    );
    approve('ada');
    await settle();
    submit('old@example.com');
    await settle();
    expect(waitingIds()).toEqual(['gate1', 'opaque']);

    submit('new@example.com');
    await settle();
    expect(requests[2].resume).toEqual([
      gateEntry('gate1', 'ada'),
      formEntry('opaque', 'new@example.com'),
    ]);
  });

  it('surfaces a rejected resume and lists the interrupts as waiting again', async () => {
    const { agent, waitingIds, approve, submit } = await parkOn(BOTH);
    const listeners = process.listeners('unhandledRejection');
    const onRejection = vi.fn();
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', onRejection);
    try {
      vi.spyOn(agent, 'runAgent').mockRejectedValueOnce(new Error('offline'));
      approve('ada');
      submit('ada@example.com');
      await settle();
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const listener of listeners) process.on('unhandledRejection', listener);
    }
    expect(onRejection.mock.calls[0][0]).toEqual(new Error('offline'));
    expect(waitingIds()).toEqual(['gate1', 'form1']);
  });

  it('drops an action taken during the resume once the run parks on a new set', async () => {
    const { agent, requests, waitingIds, approve, submit } = await parkOn(BOTH, {
      runs: [[parkedOn({ id: 'next' })]],
      onAction: async (action) => {
        if (JSON.stringify(action).includes('late@example.com')) await settle();
      },
    });
    agent.subscribe({ onRunStartedEvent: () => submit('late@example.com') });
    approve('ada');
    submit('ada@example.com');
    await settle();
    await settle();

    expect(waitingIds()).toEqual(['next']);
    expect(requests).toHaveLength(2);
    expect(agent.messages.filter((message) => message.role === 'user')).toEqual([]);
  });

  it('sends no extra request when the last component is submitted twice', async () => {
    const { agent, requests, approve, submit } = await parkOn(BOTH);
    approve('ada');
    submit('ada@example.com');
    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(agent.messages.filter((message) => message.role === 'user')).toEqual([]);
  });

  it('drops a replaced decision that settles after the resume', async () => {
    const { agent, requests, approve, submit } = await parkOn(BOTH, {
      onAction: async (action) => {
        if (JSON.stringify(action).includes('slow')) await settle();
      },
    });
    approve('slow');
    approve('bob');
    submit('ada@example.com');
    await settle();
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].resume).toContainEqual(gateEntry('gate1', 'bob'));
    expect(agent.messages.filter((message) => message.role === 'user')).toEqual([]);
  });

  it('accepts an answer to the next set that was given while the resume ran', async () => {
    const { agent, requests, approve, submit } = await parkOn([{ id: 'gate1' }], {
      runs: [[parkedOn({ id: 'form1' })]],
      onAction: async (action) => {
        if (action.type === 'ACTION_TRIGGERED') await settle();
      },
    });
    let runs = 0;
    agent.subscribe({
      onRunStartedEvent: () => {
        runs += 1;
        if (runs === 1) submit('ada@example.com');
      },
    });
    approve('ada');
    await settle();
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([formEntry('form1', 'ada@example.com')]);
  });

  it.each([
    ['metadata', { id: 'y', metadata: { componentId: 'gate1' } }],
    ['id', { id: 'gate1' }],
  ])(
    'does not let an unrelated component answer an interrupt that names another by %s',
    async (_link, gateInterrupt) => {
      const { requests, waitingIds, submit, bridge } = await parkOn(
        [{ id: 'form1' }, gateInterrupt],
        { resumeMode: 'interrupt' },
      );
      submit('ada@example.com');
      await settle();
      bridge.documents.get('m1')?.store.dispatch({
        type: 'ACTION_TRIGGERED',
        componentId: 'other-button',
        actionId: 'refresh',
        payload: {},
      });
      await settle();
      expect(requests).toHaveLength(1);
      expect(waitingIds()).toEqual([gateInterrupt.id]);
    },
  );

  it('sends nothing after dispose', async () => {
    const { requests, waitingIds, approve, submit, bridge } = await parkOn(BOTH);
    approve('ada');
    await settle();
    bridge.dispose();
    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(1);
    expect(waitingIds()).toEqual([]);
  });
});

describe('an action taken while a resume is in flight', () => {
  const GATE = [{ id: 'gate1' }];
  const BOTH = [{ id: 'gate1' }, { id: 'form1' }];

  /** Resume `interrupts`, and stop the resumed run once it has streamed a new document `m2`. */
  async function resumeInto(
    interrupts: { id: string }[],
    lastSteps: RunStep[],
    options: MdmaAgentBridgeOptions & { runs?: RunStep[][] } = {},
  ) {
    const { paused, resume: finishRun } = pause();
    const parkedRun = await parkOn(interrupts, {
      ...options,
      runs: [[...streamedText('m2', MULTI_DOC), paused, ...lastSteps], ...(options.runs ?? [])],
    });
    parkedRun.approve('ada');
    if (interrupts.length > 1) parkedRun.submit('ada@example.com');
    await vi.waitFor(() => expect(parkedRun.bridge.documents.has('m2')).toBe(true));
    return { ...parkedRun, finishRun };
  }

  it.each([
    ['one interrupt', GATE],
    ['several interrupts', BOTH],
  ])('answers the next set from a new document after %s', async (_name, interrupts) => {
    const { agent, requests, waitingIds, approve, finishRun } = await resumeInto(interrupts, [
      parkedOn(...GATE),
    ]);
    approve('bob', 'm2');
    await settle();
    expect(requests).toHaveLength(2);

    finishRun();
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([gateEntry('gate1', 'bob')]);
    expect(waitingIds()).toEqual([]);
    expect(userMessages(agent)).toEqual([]);
  });

  it('answers the next set when onAction settles after the run finished', async () => {
    const { requests, approve, finishRun } = await resumeInto(BOTH, [parkedOn(...GATE)], {
      onAction: async (action) => {
        if (JSON.stringify(action).includes('slow')) await settle();
      },
    });
    approve('slow', 'm2');
    finishRun();
    await settle();
    await settle();
    expect(requests[2]?.resume).toEqual([gateEntry('gate1', 'slow')]);
  });

  it('sends the latest of two answers given in a new document', async () => {
    const { agent, requests, approve, finishRun } = await resumeInto(BOTH, [parkedOn(...GATE)]);
    approve('bob', 'm2');
    approve('eve', 'm2');
    finishRun();
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([gateEntry('gate1', 'eve')]);
    expect(userMessages(agent)).toEqual([]);
  });

  it.each([
    ['one interrupt', GATE],
    ['several interrupts', BOTH],
  ])('ignores a repeated action on the answered document after %s', async (_name, interrupts) => {
    const { agent, requests, waitingIds, approve, finishRun } = await resumeInto(interrupts, [
      parkedOn(...GATE),
    ]);
    approve('bob');
    finishRun();
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1']);
    expect(userMessages(agent)).toEqual([]);
  });

  it.each(['auto', 'interrupt'] as const)(
    'does not answer an interrupt that names nothing from an older document in %s mode',
    async (resumeMode) => {
      const { agent, requests, waitingIds, submit, finishRun } = await resumeInto(
        GATE,
        [parkedOn({ id: 'delete-prod-db' })],
        { resumeMode },
      );
      submit('ada@example.com');
      finishRun();
      await settle();
      expect(requests).toHaveLength(2);
      expect(waitingIds()).toEqual(['delete-prod-db']);
      expect(userMessages(agent)).toEqual([]);
    },
  );

  it('ignores a repeated action on a document from a failed attempt during the retry', async () => {
    const { paused, resume: finishRetry } = pause();
    const { agent, requests, waitingIds, approve, finishRun } = await resumeInto(
      GATE,
      [{ type: 'RUN_ERROR', message: 'model unavailable' }],
      { runs: [[paused, parkedOn(...GATE)]] },
    );
    finishRun();
    await settle();
    approve('bob', 'm2');
    await settle();
    expect(requests).toHaveLength(3);

    approve('bob', 'm2');
    finishRetry();
    await settle();
    expect(requests).toHaveLength(3);
    expect(waitingIds()).toEqual(['gate1']);
    expect(userMessages(agent)).toEqual([]);
  });

  it('opens a user turn when the resumed run finishes without interrupts', async () => {
    const { agent, requests, approve, finishRun } = await resumeInto(BOTH, [RUN_FINISHED]);
    approve('bob', 'm2');
    await settle();
    expect(requests).toHaveLength(2);

    finishRun();
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toBeUndefined();
    expect(userMessages(agent)).toHaveLength(1);
  });

  it('drops the action when the resumed run errors', async () => {
    const { agent, requests, waitingIds, approve, finishRun } = await resumeInto(BOTH, [
      { type: 'RUN_ERROR', message: 'model unavailable' },
    ]);
    approve('bob', 'm2');
    finishRun();
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1', 'form1']);
    expect(userMessages(agent)).toEqual([]);
  });

  it('ends the resume at RUN_FINISHED while the response is still open', async () => {
    const { paused: responseOpen, resume: closeResponse } = pause();
    const { agent, requests, approve, finishRun } = await resumeInto(BOTH, [
      RUN_FINISHED,
      responseOpen,
    ]);
    finishRun();
    await settle();
    approve('bob');
    await settle();
    expect(userMessages(agent)).toHaveLength(1);
    expect(requests).toHaveLength(3);
    closeResponse();
    await settle();
  });
});

describe('an action that outlives the interrupts it was taken against', () => {
  const GATE = { id: 'gate1' };
  const UNNAMED = { id: 'delete-prod-db' };

  /** `onAction` that holds back the actions containing `slow` until the test lets them go. */
  function slowActions() {
    const { paused, resume: letGo } = pause();
    const onAction: MdmaAgentBridgeOptions['onAction'] = async (action) => {
      if (JSON.stringify(action).includes('slow')) await paused;
    };
    return { onAction, letGo };
  }

  /** Park on `gate1`, answer it, and stop the resumed run once it has streamed document `m2`. */
  async function holdFor(
    next: { id: string; [field: string]: unknown }[],
    { runs = [], ...options }: MdmaAgentBridgeOptions & { runs?: RunStep[][] } = {},
  ) {
    const { paused, resume: finishRun } = pause();
    const parkedRun = await parkOn([GATE], {
      ...options,
      runs: [[...streamedText('m2', MULTI_DOC), paused, parkedOn(...next)], ...runs],
    });
    const runAgent = vi.spyOn(parkedRun.agent, 'runAgent');
    parkedRun.approve('ada');
    await vi.waitFor(() => expect(parkedRun.bridge.documents.has('m2')).toBe(true));
    return { ...parkedRun, finishRun, runAgent };
  }

  it.each(['auto', 'interrupt'] as const)(
    'does not answer a later interrupt that names nothing in %s mode',
    async (resumeMode) => {
      const { onAction, letGo } = slowActions();
      const { agent, requests, waitingIds, approve, submit } = await parkOn([GATE], {
        runs: [[parkedOn(UNNAMED)]],
        onAction,
        resumeMode,
      });
      submit('slow@example.com');
      approve('ada');
      await settle();
      expect(waitingIds()).toEqual([UNNAMED.id]);

      letGo();
      await settle();
      expect(requests).toHaveLength(2);
      expect(waitingIds()).toEqual([UNNAMED.id]);
      expect(userMessages(agent)).toEqual([]);
    },
  );

  it('answers a later interrupt that names its component', async () => {
    const { onAction, letGo } = slowActions();
    const next = { id: 'next', metadata: { componentId: 'form1' } };
    const { requests, approve, submit } = await parkOn([GATE], {
      runs: [[parkedOn(next)]],
      onAction,
    });
    submit('slow@example.com');
    approve('ada');
    await settle();
    letGo();
    await settle();
    expect(requests[2]?.resume).toEqual([formEntry('next', 'slow@example.com')]);
  });

  it.each([
    ['first', ['approve', 'submit']],
    ['last', ['submit', 'approve']],
  ])('sends the matching held answer when it was given %s', async (_name, order) => {
    const { agent, requests, waitingIds, approve, submit, finishRun, runAgent } = await holdFor([
      GATE,
    ]);
    for (const step of order) {
      if (step === 'approve') approve('bob', 'm2');
      else submit('ada@example.com', 'm2');
    }
    finishRun();
    await settle();

    expect(runAgent).toHaveBeenCalledTimes(2);
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([gateEntry('gate1', 'bob')]);
    expect(waitingIds()).toEqual([]);
    expect(userMessages(agent)).toHaveLength(1);
    expect(requests[2].messages).toContainEqual(userMessages(agent)[0]);
  });

  it('leaves the unnamed interrupt to the held answer that no other interrupt names', async () => {
    const { agent, requests, approve, submit, finishRun } = await holdFor([GATE, UNNAMED]);
    submit('ada@example.com', 'm2');
    approve('bob', 'm2');
    finishRun();
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([
      gateEntry('gate1', 'bob'),
      formEntry(UNNAMED.id, 'ada@example.com'),
    ]);
    expect(userMessages(agent)).toEqual([]);
  });

  it('keeps a lone unmatched answer as a message for the next resume', async () => {
    const { agent, requests, waitingIds, approve, submit, finishRun, runAgent } = await holdFor([
      GATE,
    ]);
    submit('ada@example.com', 'm2');
    finishRun();
    await settle();
    expect(runAgent).toHaveBeenCalledTimes(1);
    expect(waitingIds()).toEqual(['gate1']);
    expect(userMessages(agent)).toHaveLength(1);

    approve('bob', 'm2');
    await settle();
    expect(requests[2].resume).toEqual([gateEntry('gate1', 'bob')]);
    expect(requests[2].messages).toContainEqual(userMessages(agent)[0]);
  });

  it('drops an unmatched held answer in interrupt mode', async () => {
    const { agent, requests, waitingIds, submit, finishRun } = await holdFor([GATE], {
      resumeMode: 'interrupt',
    });
    submit('ada@example.com', 'm2');
    finishRun();
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1']);
    expect(userMessages(agent)).toEqual([]);
  });

  it('keeps a held answer that settles after its own set was resumed as a message', async () => {
    const { onAction, letGo } = slowActions();
    const { agent, requests, waitingIds, approve, submit, finishRun } = await holdFor([GATE], {
      onAction,
      runs: [[parkedOn(UNNAMED)]],
    });
    submit('slow@example.com', 'm2');
    approve('bob', 'm2');
    finishRun();
    await settle();
    expect(waitingIds()).toEqual([UNNAMED.id]);

    letGo();
    await settle();
    expect(requests).toHaveLength(3);
    expect(waitingIds()).toEqual([UNNAMED.id]);
    expect(userMessages(agent)).toHaveLength(1);
  });

  it('keeps a held answer that settles during a resume that then errors', async () => {
    const { onAction, letGo } = slowActions();
    const { paused, resume: failRun } = pause();
    const { agent, requests, waitingIds, approve, submit, finishRun } = await holdFor([GATE], {
      onAction,
      runs: [[paused, { type: 'RUN_ERROR', message: 'model unavailable' }]],
    });
    submit('slow@example.com', 'm2');
    approve('bob', 'm2');
    finishRun();
    await settle();
    letGo();
    await settle();
    expect(userMessages(agent)).toEqual([]);

    failRun();
    await settle();
    expect(requests).toHaveLength(3);
    expect(waitingIds()).toEqual(['gate1']);
    expect(userMessages(agent)).toHaveLength(1);
  });

  /** Let `slow` actions settle while the client still handles the next RUN_FINISHED. */
  function letGoOnFinish(agent: HttpAgent, letGo: () => void) {
    agent.subscribe({
      onRunFinishedEvent: async () => {
        letGo();
        for (let tick = 0; tick < 20; tick++) await Promise.resolve();
      },
    });
  }

  it.each([
    ['bridge', [GATE]],
    ['host', [GATE, UNNAMED]],
  ])(
    'answers a named interrupt when it settles while a %s resume is closing',
    async (resumedBy, interrupts) => {
      const { onAction, letGo } = slowActions();
      const next = { id: 'next', metadata: { componentId: 'form1' } };
      const { agent, requests, approve, submit } = await parkOn(interrupts, {
        runs: [[parkedOn(next)]],
        onAction,
      });
      const runAgent = vi.spyOn(agent, 'runAgent');
      letGoOnFinish(agent, letGo);
      submit('slow@example.com');
      if (resumedBy === 'bridge') approve('ada');
      else {
        await agent.runAgent({
          resume: interrupts.map(({ id }) => ({ interruptId: id, status: 'cancelled' })),
        });
      }
      await settle();
      expect(runAgent).toHaveBeenCalledTimes(2);
      expect(requests[2]?.resume).toEqual([formEntry('next', 'slow@example.com')]);
    },
  );

  it('opens one accepted user turn when it settles while an empty finish is closing', async () => {
    const { onAction, letGo } = slowActions();
    const { agent, requests, approve, submit } = await parkOn([GATE], {
      runs: [[RUN_FINISHED]],
      onAction,
    });
    letGoOnFinish(agent, letGo);
    submit('slow@example.com');
    approve('ada');
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toBeUndefined();
    expect(userMessages(agent)).toHaveLength(1);
  });

  it('sends nothing when onAction settles after dispose', async () => {
    const { onAction, letGo } = slowActions();
    const { agent, bridge, approve } = await parkOn([GATE], { onAction });
    const runAgent = vi.spyOn(agent, 'runAgent');
    approve('slow');
    bridge.dispose();
    letGo();
    await settle();
    expect(runAgent).not.toHaveBeenCalled();
    expect(userMessages(agent)).toEqual([]);
  });

  it('sends a resume the client refuses only once', async () => {
    const { approve, submit, finishRun, runAgent } = await holdFor([GATE, UNNAMED]);
    const listeners = process.listeners('unhandledRejection');
    const onRejection = vi.fn();
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', onRejection);
    try {
      approve('bob', 'm2');
      submit('ada@example.com', 'm2');
      runAgent.mockRejectedValue(new Error('refused'));
      finishRun();
      await settle();
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const listener of listeners) process.on('unhandledRejection', listener);
    }
    expect(runAgent).toHaveBeenCalledTimes(2);
    expect(onRejection).toHaveBeenCalledTimes(1);
  });

  it('adds an action from before the park as a message when nothing matches it', async () => {
    const { onAction, letGo } = slowActions();
    const { paused, resume: finishRun } = pause();
    const other = { id: 'other', metadata: { componentId: 'other-form' } };
    const { agent, requests } = scriptedAgent([
      ...streamedText('m1', MULTI_DOC),
      paused,
      parkedOn(GATE, other),
    ]);
    const bridge = createMdmaAgentBridge(agent, { onAction });
    const run = agent.runAgent();
    await vi.waitFor(() => expect(bridge.documents.has('m1')).toBe(true));
    bridge.documents.get('m1')!.store.dispatch({
      type: 'ACTION_TRIGGERED',
      componentId: 'form1',
      actionId: 'submit-form1',
      payload: { email: 'slow@example.com' },
    });
    finishRun();
    await run;
    letGo();
    await settle();
    expect(requests).toHaveLength(1);
    expect(userMessages(agent)).toHaveLength(1);
  });
});

describe('an action taken while nothing is parked', () => {
  const UNNAMED = { id: 'delete-prod-db' };

  function submitSlowly(bridge: MdmaAgentBridge) {
    bridge.documents.get('m1')!.store.dispatch({
      type: 'ACTION_TRIGGERED',
      componentId: 'form1',
      actionId: 'submit-form1',
      payload: { email: 'slow@example.com' },
    });
  }

  function holdActions(...runs: RunStep[][]) {
    const { paused, resume: letGo } = pause();
    const { agent, requests } = scriptedAgent(...runs);
    const bridge = createMdmaAgentBridge(agent, { onAction: () => paused });
    return { agent, requests, bridge, letGo, waitingIds: () => bridge.interrupts.map((i) => i.id) };
  }

  /** Render `m1` in a run that ends with `end`, act on it, then park a later run on `next`. */
  async function parkLaterRun(end: WireEvent, next: { id: string; [field: string]: unknown }[]) {
    const held = holdActions([...streamedText('m1', MULTI_DOC), end], [parkedOn(...next)]);
    await held.agent.runAgent().catch(() => undefined);
    await held.bridge.flush();
    submitSlowly(held.bridge);
    await held.agent.runAgent();
    return held;
  }

  it.each([
    ['finished', RUN_FINISHED],
    ['errored', { type: 'RUN_ERROR', message: 'model unavailable' }],
  ])('does not answer an interrupt that names nothing after its own run %s', async (_name, end) => {
    const { agent, requests, waitingIds, letGo } = await parkLaterRun(end, [UNNAMED]);
    letGo();
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual([UNNAMED.id]);
    expect(userMessages(agent)).toEqual([]);
  });

  it.each([
    ['metadata', { id: 'next', metadata: { componentId: 'form1' } }],
    ['id', { id: 'form1' }],
  ])('answers an interrupt of a later run that names it by %s', async (_link, next) => {
    const { requests, letGo } = await parkLaterRun(RUN_FINISHED, [next]);
    letGo();
    await settle();
    expect(requests[2]?.resume).toEqual([formEntry(next.id, 'slow@example.com')]);
  });

  it('answers an interrupt that names nothing when taken in an older document after the park', async () => {
    const { agent, requests, bridge, letGo } = holdActions(
      [...streamedText('m1', MULTI_DOC), RUN_FINISHED],
      [parkedOn(UNNAMED)],
    );
    await agent.runAgent();
    await bridge.flush();
    await agent.runAgent();
    submitSlowly(bridge);
    letGo();
    await settle();
    expect(requests[2]?.resume).toEqual([formEntry(UNNAMED.id, 'slow@example.com')]);
  });

  it('opens a user turn when a later run finishes without interrupts', async () => {
    const { agent, requests, bridge, letGo } = holdActions([
      ...streamedText('m1', MULTI_DOC),
      RUN_FINISHED,
    ]);
    await agent.runAgent();
    await bridge.flush();
    submitSlowly(bridge);
    await agent.runAgent();
    letGo();
    await settle();
    expect(requests).toHaveLength(3);
    expect(userMessages(agent)).toHaveLength(1);
  });

  it('does not answer a later run of the same stream', async () => {
    const { paused, resume: startNextRun } = pause();
    const { agent, requests, bridge, waitingIds, letGo } = holdActions([
      ...streamedText('m1', MULTI_DOC),
      RUN_FINISHED,
      paused,
      { type: 'RUN_STARTED', threadId: 'thread', runId: 'run-2' },
      { ...parkedOn(UNNAMED), runId: 'run-2' },
    ]);
    const run = agent.runAgent();
    await vi.waitFor(() => expect(bridge.documents.has('m1')).toBe(true));
    await settle();
    submitSlowly(bridge);
    startNextRun();
    await run;
    letGo();
    await settle();
    expect(requests).toHaveLength(1);
    expect(waitingIds()).toEqual([UNNAMED.id]);
  });

  it.each([
    ['alone', false],
    ['while another run overlaps it', true],
  ])(
    'answers an interrupt that names nothing when its own run parks %s',
    async (_name, overlaps) => {
      const { paused, resume: finishRun } = pause();
      const { agent, requests, bridge, letGo } = holdActions(
        [...streamedText('m1', MULTI_DOC), paused, parkedOn(UNNAMED)],
        ...(overlaps ? [[RUN_FINISHED]] : []),
      );
      const run = agent.runAgent();
      await vi.waitFor(() => expect(bridge.documents.has('m1')).toBe(true));
      submitSlowly(bridge);
      if (overlaps) await agent.runAgent();
      finishRun();
      await run;
      letGo();
      await settle();
      expect(requests.at(-1)?.resume).toEqual([formEntry(UNNAMED.id, 'slow@example.com')]);
    },
  );

  it('answers the run that streamed its document again', async () => {
    const { paused, resume: finishRun } = pause();
    const { agent, requests, bridge, letGo } = holdActions(
      [...streamedText('m1', FORM_DOC), RUN_FINISHED],
      [...streamedText('m1', MULTI_DOC), paused, parkedOn(UNNAMED)],
    );
    await agent.runAgent();
    const run = agent.runAgent();
    await vi.waitFor(() =>
      expect(bridge.documents.get('m1')?.store.getComponentState('gate1')).toBeDefined(),
    );
    submitSlowly(bridge);
    finishRun();
    await run;
    letGo();
    await settle();
    expect(requests[2]?.resume).toEqual([formEntry(UNNAMED.id, 'slow@example.com')]);
  });
});

describe('a resume that does not finish', () => {
  it('keeps the decision for a single interrupt when the resumed run errors', async () => {
    const { requests, waitingIds, approve } = await parkOn([{ id: 'gate1' }], {
      runs: [[{ type: 'RUN_ERROR', message: 'model unavailable' }]],
    });
    approve('ada');
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual(['gate1']);

    approve('ada');
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([gateEntry('gate1', 'ada')]);
    expect(waitingIds()).toEqual([]);
  });

  it('keeps every decision when the resume is aborted', async () => {
    const { paused, resume: finishRun } = pause();
    const { agent, requests, waitingIds, approve, submit } = await parkOn(
      [{ id: 'gate1' }, { id: 'form1' }],
      { runs: [[paused, RUN_FINISHED]] },
    );
    approve('ada');
    submit('ada@example.com');
    await settle();
    expect(requests).toHaveLength(2);
    expect(waitingIds()).toEqual([]);

    agent.abortRun();
    await settle();
    expect(waitingIds()).toEqual(['gate1', 'form1']);

    approve('bob');
    await settle();
    expect(requests).toHaveLength(3);
    expect(requests[2].resume).toEqual([
      gateEntry('gate1', 'bob'),
      formEntry('form1', 'ada@example.com'),
    ]);
    expect(waitingIds()).toEqual([]);
    finishRun();
  });
});
