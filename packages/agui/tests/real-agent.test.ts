import { HttpAgent } from '@ag-ui/client';
import { describe, expect, it, vi } from 'vitest';
import { type MdmaAgentBridgeOptions, createMdmaAgentBridge } from '../src/bridge.js';

type WireEvent = { type: string; [field: string]: unknown };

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

const RUN_FINISHED: WireEvent = { type: 'RUN_FINISHED', threadId: 'thread', runId: 'run' };

/** A real `HttpAgent` whose server answers each run with the next scripted event list. */
function scriptedAgent(...runs: WireEvent[][]) {
  const requests: Record<string, unknown>[] = [];
  const agent = new HttpAgent({
    url: 'http://agent.test',
    threadId: 'thread',
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const events = [
        { type: 'RUN_STARTED', threadId: 'thread', runId: 'run' },
        ...(runs.shift() ?? [RUN_FINISHED]),
      ];
      return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''), {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  });
  return { agent, requests };
}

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
