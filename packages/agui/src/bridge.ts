import type { AttachableRegistry, DocumentStore } from '@mobile-reality/mdma-runtime';
import type { MdmaRoot, StoreAction } from '@mobile-reality/mdma-spec';
import { containsMdma } from './contains-mdma.js';
import {
  type AgentRun,
  type Decision,
  type ParkedInterrupts,
  type ResumeInFlight,
  isFullyAnswered,
  matchInterrupts,
  matchNamedInterrupts,
  parkInterrupts,
  recordDecision,
  resumeEntries,
  startResume,
} from './parked-interrupts.js';
import { parseMdma } from './parse.js';
import { toolResultDetail } from './tool-result-detail.js';
import type {
  AguiAgent,
  AguiCustomEvent,
  AguiInterrupt,
  AguiReasoningParams,
  AguiRunFinishedParams,
  AguiStateDeltaParams,
  AguiStateSnapshotParams,
  AguiStepParams,
  AguiSubscriber,
  AguiSubscription,
  AguiToolCallArgsParams,
  AguiToolCallEndParams,
  AguiToolCallResultParams,
  AguiToolCallStartParams,
} from './types.js';

/** The store actions that represent a user decision worth routing back to the agent. */
export type MdmaActionEvent = Extract<
  StoreAction,
  { type: 'ACTION_TRIGGERED' | 'APPROVAL_GRANTED' | 'APPROVAL_DENIED' | 'INTEGRATION_CALLED' }
>;

/**
 * The `CUSTOM` event `name` that carries out-of-band MDMA (delivery Option B). A BE that prefers
 * not to interleave MDMA into visible assistant prose emits `{ type: 'CUSTOM', name: 'mdma',
 * value }` where `value` is either the markdown string or `{ messageId?, markdown }`. The markdown
 * still contains a ```mdma fence — same format as inline, just on a dedicated channel.
 */
export const MDMA_CUSTOM_EVENT_NAME = 'mdma';

/** Where a message's MDMA text arrived from. */
export type MdmaSourceOrigin = 'text' | 'custom';

/**
 * A single unit of MDMA-bearing text to (re)parse, tagged with where it came from. Generalizing
 * `ingest` over this descriptor is what lets a second delivery channel (the `CUSTOM` event) feed
 * the exact same parse/store/render pipeline as inline assistant text, with no forked code path.
 */
interface MdmaSource {
  messageId: string;
  text: string;
  /** Parse now (complete text) vs. throttle (mid-stream). */
  immediate: boolean;
  origin: MdmaSourceOrigin;
  run: AgentRun;
}

const ACTION_TYPES = new Set<StoreAction['type']>([
  'ACTION_TRIGGERED', // button click, form submit, tasklist completion
  'APPROVAL_GRANTED',
  'APPROVAL_DENIED',
  'INTEGRATION_CALLED', // webhook trigger / execution result
]);

/**
 * The agent's shared state as the bridge consumes it (Phase 4): `componentId → values`, the same
 * shape as the document store's `initialState`. New MDMA stores are hydrated from it, so a form
 * the agent re-renders can come up pre-filled from state.
 */
export type MdmaSharedState = Record<string, Record<string, unknown>>;

/** The kinds of agentic activity the bridge surfaces alongside MDMA (Phase 2). */
export type MdmaActivityKind = 'tool' | 'step' | 'reasoning';

/** Whether an activity is still in progress or has completed. */
export type MdmaActivityStatus = 'running' | 'done';

/**
 * One item in the agentic activity feed — a tool call, a run step, or a reasoning stream. This is
 * intentionally *separate* from {@link MdmaMessageState}: tool/step/reasoning events never enter
 * the MDMA document store, they render as their own timeline so agent activity and rendered
 * documents stay cleanly decoupled.
 */
export interface MdmaActivity {
  /** Stable id across an activity's lifetime (tool-call id, step handle, reasoning message id). */
  id: string;
  kind: MdmaActivityKind;
  /** Human label — the tool name, the step name, or `reasoning`. */
  label: string;
  status: MdmaActivityStatus;
  /** Streamed detail — accumulating tool args, the tool result, or the reasoning text. */
  detail?: string;
}

/** Live render state for a single streamed assistant message. */
export interface MdmaMessageState {
  messageId: string;
  content: string;
  ast: MdmaRoot;
  store: DocumentStore;
  /** Which channel this message's MDMA arrived on — inline assistant text or a `CUSTOM` event. */
  source: MdmaSourceOrigin;
}

export interface MdmaAgentBridgeOptions {
  /** Debounce window between re-parses of a streaming message. Default 150ms. */
  throttleMs?: number;
  /** Registry factory for the document store (defaults to the core attachables). */
  createRegistry?: () => AttachableRegistry;
  /**
   * Seed component values when a message's store is first created — e.g. restoring a persisted
   * conversation fetched from a backend so its forms/approvals/tasklists render pre-populated.
   * Keyed by component id → its `values` map (the shape under `getState().components`). Applies
   * only to freshly-created components across the whole conversation; ids absent from a given
   * message are ignored.
   */
  initialState?: Record<string, Record<string, unknown>>;
  /**
   * Called whenever a message's store is created or updated from newly parsed MDMA — the hook
   * point for a UI to (re)render. Fires with the same store instance across a message's lifetime.
   */
  onDocument?: (message: MdmaMessageState) => void;
  /**
   * Called whenever an agentic activity (tool call / step / reasoning) is created or advances.
   * Receives the updated item plus the full ordered feed. Purely observational — activity never
   * affects MDMA rendering.
   */
  onActivity?: (activity: MdmaActivity, feed: readonly MdmaActivity[]) => void;
  /**
   * Called whenever the agent's shared state changes (`STATE_SNAPSHOT` / `STATE_DELTA`). The state
   * (`componentId → values`) is used to hydrate newly-created MDMA stores. Purely observational.
   */
  onState?: (state: Readonly<MdmaSharedState>) => void;
  /**
   * Called when the user triggers a decision (form submit / button / tasklist completion /
   * approve / deny / webhook trigger) inside a rendered document. Return `false` to take over
   * resumption yourself (e.g. resolve an AG-UI interrupt
   * so the parked run continues with state intact); return `true` or nothing to let the bridge
   * perform its default resume (`addMessage` + `runAgent`).
   */
  onAction?: (
    action: MdmaActionEvent,
    message: MdmaMessageState,
  ) => boolean | void | Promise<boolean> | Promise<void>;
  /**
   * How a user decision resumes the run:
   * - `auto` (default) — if the parked run has an interrupt matching the answered component, resolve
   *   THAT interrupt (`runAgent({ resume })`); otherwise fall back to a fresh user turn.
   * - `interrupt` — only ever resolve a matching interrupt; if none matches, do nothing.
   * - `user-turn` — always open a fresh user turn (`addMessage` + `runAgent`), the pre-Phase-3 behavior.
   */
  resumeMode?: 'auto' | 'interrupt' | 'user-turn';
  /**
   * Called with the interrupts still waiting for the user: when a run parks, when one is answered,
   * and when a failed resume puts the set back.
   */
  onInterrupt?: (interrupts: readonly AguiInterrupt[]) => void;
  /**
   * Override the default resume behavior entirely. When provided it fully replaces both the
   * interrupt-resume and user-turn paths.
   */
  resume?: (
    action: MdmaActionEvent,
    message: MdmaMessageState,
    agent: AguiAgent,
  ) => void | Promise<void>;
  /** Injectable clock (ms). Defaults to `Date.now`; overridden in tests. */
  now?: () => number;
}

export interface MdmaAgentBridge {
  /** Message states keyed by AG-UI message id. */
  readonly documents: ReadonlyMap<string, MdmaMessageState>;
  /** The agentic activity feed (tool calls / steps / reasoning), in first-seen order. */
  readonly activity: readonly MdmaActivity[];
  /** Unresolved human-in-the-loop interrupts the run is currently parked on. */
  readonly interrupts: readonly AguiInterrupt[];
  /** The agent's shared state (`componentId → values`) that hydrates new MDMA stores. */
  readonly state: Readonly<MdmaSharedState>;
  /** Force an immediate re-parse of a message's latest buffered content (or all pending). */
  flush(messageId?: string): Promise<void>;
  /** Detach from the agent and drop all per-message stores/subscriptions. */
  dispose(): void;
}

interface PendingBuffer {
  latest: string;
  lastParseAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  /** Monotonic parse request id — guards "latest content wins" across async parses. */
  seq: number;
  applied: number;
  /** Channel the latest text arrived on — surfaced on the rendered `MdmaMessageState`. */
  origin: MdmaSourceOrigin;
  /** The run that streamed the latest text. */
  run: AgentRun;
}

/**
 * Bridge an AG-UI agent to MDMA rendering. Subscribes to the agent's streamed text, parses any
 * embedded MDMA into a per-message document store (created once, then `updateAst`-ed), and routes
 * the resulting user actions back into the agent run.
 */
export function createMdmaAgentBridge(
  agent: AguiAgent,
  options: MdmaAgentBridgeOptions = {},
): MdmaAgentBridge {
  const throttleMs = options.throttleMs ?? 150;
  const now = options.now ?? Date.now;

  const documents = new Map<string, MdmaMessageState>();
  const pending = new Map<string, PendingBuffer>();
  const actionUnsubs = new Map<string, () => void>();
  let disposed = false;
  /** Fallback id counter for `CUSTOM`-delivered MDMA that omits its own `messageId`. */
  let customSeq = 0;
  /** The human-in-the-loop interrupts the most recent run parked on, until they are resumed. */
  let parked = parkInterrupts([]);
  /** The resume in flight. While it is set, `parked` is empty. */
  let resuming: ResumeInFlight | undefined;
  let resumesStarted = 0;
  /** A finished run whose interrupts the AG-UI client has not registered yet. */
  let closing: ResumeInFlight | undefined;
  /** How many parked sets are gone, so that an action can tell whether it outlived one. */
  let retiredSets = 0;
  let actionSeq = 0;
  /** Runs that have not ended yet, by {@link runKey}. */
  const openRuns = new WeakMap<object, AgentRun>();
  /** Agent shared state (Phase 4) — hydrates new MDMA stores; updated by STATE_SNAPSHOT/DELTA. */
  let sharedState: MdmaSharedState = {};

  // Agentic activity feed (Phase 2). Ordered list + id index; steps are keyed by name while running
  // so a STEP_FINISHED can close the matching STEP_STARTED.
  const activity: MdmaActivity[] = [];
  const activityById = new Map<string, MdmaActivity>();
  const runningStepId = new Map<string, string>();
  let stepSeq = 0;

  /** Create or advance an activity item (immutably), then notify. */
  function upsertActivity(id: string, patch: Omit<MdmaActivity, 'id'>): void {
    if (disposed) return;
    const prev = activityById.get(id);
    const next: MdmaActivity = { id, ...patch, detail: patch.detail ?? prev?.detail };
    activityById.set(id, next);
    if (prev) activity[activity.indexOf(prev)] = next;
    else activity.push(next);
    options.onActivity?.(next, activity);
  }

  async function reparse(messageId: string): Promise<void> {
    const buf = pending.get(messageId);
    if (!buf || disposed) return;

    const content = buf.latest;
    const requestSeq = ++buf.seq;
    buf.lastParseAt = now();

    const existing = documents.get(messageId);
    let result: { ast: MdmaRoot; store: DocumentStore };
    try {
      result = await parseMdma(content, {
        existingStore: existing?.store,
        createRegistry: options.createRegistry,
        // Hydrate new stores from the static seed overlaid with the agent's shared state (Phase 4).
        initialState: { ...options.initialState, ...sharedState },
      });
    } catch {
      // Partial/invalid MDMA mid-stream is expected; keep the last good render.
      return;
    }

    // Latest-content-wins: a newer parse for this message already landed — drop this one.
    if (disposed || requestSeq <= buf.applied) return;
    buf.applied = requestSeq;

    const state: MdmaMessageState = {
      messageId,
      content,
      ast: result.ast,
      store: result.store,
      source: buf.origin,
    };
    const isNewStore = !existing || existing.store !== result.store;
    documents.set(messageId, state);

    if (isNewStore) attachActions(state);
    options.onDocument?.(state);
  }

  function attachActions(state: MdmaMessageState): void {
    actionUnsubs.get(state.messageId)?.();
    const unsub = state.store.getEventBus().onAny((action) => {
      if (!ACTION_TYPES.has(action.type)) return;
      void handleAction(action as MdmaActionEvent, state.messageId);
    });
    actionUnsubs.set(state.messageId, unsub);
  }

  /**
   * The AG-UI client passes the same `input` object with every event of one `runAgent` call, which
   * keeps overlapping runs apart. An agent that passes none is taken to run once at a time.
   */
  function runKey(params: unknown): object {
    return (params as { input?: object } | undefined)?.input ?? agent;
  }

  function runOf(params: unknown): AgentRun {
    const key = runKey(params);
    const run = openRuns.get(key) ?? Symbol('run');
    openRuns.set(key, run);
    return run;
  }

  /** Forget a run that ended, because one stream can carry several runs with the same `input`. */
  function endRun(params: unknown): void {
    openRuns.delete(runKey(params));
  }

  function setParked(next: ParkedInterrupts): void {
    parked = next;
    options.onInterrupt?.(parked.waiting);
  }

  /** Resume with every decision of a fully answered set, or put the set back if that fails. */
  async function resumeParked(answered: ParkedInterrupts): Promise<void> {
    const resume = startResume(answered);
    resuming = resume;
    resumesStarted += 1;
    setParked(parkInterrupts([]));
    try {
      await agent.runAgent({ resume: resumeEntries(answered) });
    } finally {
      // `runAgent` also resolves on RUN_ERROR and on abort, so only RUN_FINISHED proves that the
      // agent took the decisions. They are kept: acting on any answered component sends them again.
      if (resuming === resume) {
        resuming = undefined;
        if (!disposed) {
          answered.waiting = answered.all;
          setParked(answered);
        }
      }
      release(resume);
    }
  }

  function release(resume: ResumeInFlight): void {
    if (closing === resume) closing = undefined;
    resume.release();
  }

  function isRendered(componentId: string): boolean {
    return [...documents.values()].some(({ store }) => store.getComponentState(componentId));
  }

  /**
   * Whether an action belongs to a parked set that is gone. Such an action must not reach the agent
   * as an answer to the next set, nor as a user message next to the decision it duplicates. The
   * exception is a lone interrupt with nothing parked or resuming after it: that opens a user turn.
   */
  function isOutdated(parkedAtAction: ParkedInterrupts, componentId: string): boolean {
    if (parkedAtAction === parked) return false;
    if (parkedAtAction.all.length === 1 && parked.all.length === 0 && !resuming) return false;
    return matchInterrupts(parkedAtAction, componentId, isRendered).length > 0;
  }

  /** Whether an action repeats a decision the resume in flight already carries. */
  function repeatsResumed(
    resume: ResumeInFlight | undefined,
    componentId: string,
    messageId: string,
  ): boolean {
    if (!resume || resume.newMessageIds.has(messageId)) return false;
    return matchInterrupts(resume.answered, componentId, isRendered).length > 0;
  }

  /**
   * Hold an action until no resume is in flight or closing: the interrupt a new document refers to
   * arrives only with RUN_FINISHED. Resolves to whether the action may still reach the agent.
   */
  async function outlivesResumes(
    first: ResumeInFlight,
    componentId: string,
    isNewDocument: boolean,
    retiredAtAction: number,
  ): Promise<boolean> {
    let heldBy: ResumeInFlight | undefined = first;
    while (heldBy) {
      await heldBy.released;
      const { next } = heldBy;
      if (disposed) return false;
      if (next) {
        if (isOutdated(next, componentId)) return false;
        const isNamed = matchNamedInterrupts(next, componentId).length > 0;
        // An older document cannot refer to these interrupts unless one of them names its component.
        const isOlder = !isNewDocument && retiredSets !== retiredAtAction;
        if (next.all.length > 0 && isOlder && !isNamed) return false;
        // Held actions are released together. The ones an interrupt names record their decision first.
        if (!isNamed) await Promise.resolve();
      } else if (!isNewDocument || heldBy === first) {
        return false;
      }
      heldBy = resuming ?? closing;
    }
    return !disposed;
  }

  async function answerInterrupts(
    matched: readonly AguiInterrupt[],
    decision: Decision,
    isHeld: boolean,
  ): Promise<void> {
    const answering = parked;
    const waitingBefore = answering.waiting.length;
    recordDecision(answering, matched, decision);
    const isNewlyAnswered = answering.waiting.length < waitingBefore;
    const startedBefore = resumesStarted;
    // Let every action released together settle first: the latest decision wins, and the message of
    // an unmatched one travels with the resume.
    if (isHeld) await new Promise((resolve) => setTimeout(resolve, 0));
    // Another held action may have sent this set already, and a refused resume puts it back.
    if (parked !== answering || resumesStarted !== startedBefore) return;
    if (isFullyAnswered(answering)) await resumeParked(answering);
    else if (isNewlyAnswered) options.onInterrupt?.(answering.waiting);
  }

  async function handleAction(action: MdmaActionEvent, messageId: string): Promise<void> {
    const state = documents.get(messageId);
    if (!state || disposed) return;

    const order = ++actionSeq;
    const parkedAtAction = parked;
    const resumingAtAction = resuming;
    const retiredAtAction = retiredSets;
    const documentRun = pending.get(messageId)?.run;
    const { componentId } = action;
    const isRepeated = repeatsResumed(resumingAtAction, componentId, messageId);
    const decision = await options.onAction?.(action, state);
    if (decision === false) return; // host takes over (e.g. resolves an interrupt)

    if (options.resume) {
      await options.resume(action, state, agent);
      return;
    }

    if (disposed || isRepeated) return;
    if ((options.resumeMode ?? 'auto') === 'user-turn') {
      await openUserTurn(action);
      return;
    }

    // Interrupt-based resume (Phase 3): resolve the parked run in place, preserving its state,
    // instead of opening a fresh user turn. AG-UI only accepts a resume that covers every pending
    // interrupt, so decisions are held until the last one arrives.
    if (isOutdated(parkedAtAction, componentId)) return;
    const isNewDocument = resumingAtAction?.newMessageIds.has(messageId) ?? false;
    const heldBy = resumingAtAction ?? resuming ?? closing;
    if (heldBy && !(await outlivesResumes(heldBy, componentId, isNewDocument, retiredAtAction))) {
      return;
    }

    // Only the set an action was meant for may take it without naming its component: the one parked
    // when it was taken, or else the one its document's own run parked on afterwards.
    const isMeantForParked = isNewDocument
      ? parked === resumingAtAction?.next
      : retiredSets === retiredAtAction &&
        (parked === parkedAtAction || parked.run === documentRun);
    const matched = isMeantForParked
      ? matchInterrupts(parked, componentId, isRendered, isNewDocument || undefined)
      : matchNamedInterrupts(parked, componentId);
    if (matched.length > 0) {
      const payload = serializeAction(action);
      await answerInterrupts(matched, { componentId, payload, order }, heldBy !== undefined);
      return;
    }
    if (options.resumeMode === 'interrupt') return; // strict: nothing to resolve → do nothing
    if (parked.all.length > 0) {
      if (!isMeantForParked && !isNewDocument) return;
      if (isNewDocument || parked !== parkedAtAction) {
        // AG-UI refuses a run that leaves interrupts pending. The message goes out with their resume.
        addUserMessage(action);
        return;
      }
    }
    await openUserTurn(action);
  }

  /** Default resume: hand the decision back as a user turn and re-run the agent. */
  async function openUserTurn(action: MdmaActionEvent): Promise<void> {
    addUserMessage(action);
    await agent.runAgent();
  }

  function addUserMessage(action: MdmaActionEvent): void {
    // `id` is required by AG-UI's Message schema, so always mint one.
    agent.addMessage({
      id: crypto.randomUUID(),
      role: 'user',
      content: JSON.stringify(serializeAction(action)),
    });
  }

  /** Capture interrupts when a run parks, then flush any final MDMA the run produced. */
  function onRunFinished(params: AguiRunFinishedParams): void {
    // A run the host started itself replaces the parked set too.
    const finished = resuming ?? (parked.all.length > 0 ? startResume(parked) : undefined);
    resuming = undefined;
    closing = finished;
    if (finished) retiredSets += 1;
    if (params.outcome === 'interrupt' && Array.isArray(params.interrupts)) {
      setParked(parkInterrupts(params.interrupts, runOf(params)));
    } else if (parked.all.length > 0) {
      setParked(parkInterrupts([]));
    }
    endRun(params);
    if (finished) {
      finished.next = parked;
      // The AG-UI client registers the new interrupts only after every subscriber has seen
      // RUN_FINISHED, and refuses a resume for them before that. A subscriber that handles the event
      // for longer than a macrotask makes that resume fail, which lists the interrupts as waiting.
      setTimeout(() => release(finished), 0);
    }
    void flush();
  }

  /**
   * Feed one MDMA-bearing chunk into the parse pipeline, regardless of which channel it arrived
   * on. Text events and `CUSTOM` events both funnel through here — the only difference they carry
   * is the `origin` tag and whether to parse immediately.
   */
  function ingest({ messageId, text, immediate, origin, run }: MdmaSource): void {
    if (disposed || !containsMdma(text)) return;

    let buf = pending.get(messageId);
    if (!buf) {
      buf = { latest: text, lastParseAt: 0, timer: null, seq: 0, applied: 0, origin, run };
      pending.set(messageId, buf);
      resuming?.newMessageIds.add(messageId);
    } else {
      buf.latest = text;
      buf.origin = origin;
      buf.run = run;
    }

    if (immediate) {
      if (buf.timer) {
        clearTimeout(buf.timer);
        buf.timer = null;
      }
      void reparse(messageId);
      return;
    }

    const elapsed = now() - buf.lastParseAt;
    if (elapsed >= throttleMs) {
      void reparse(messageId);
    } else if (!buf.timer) {
      buf.timer = setTimeout(() => {
        buf!.timer = null;
        void reparse(messageId);
      }, throttleMs - elapsed);
    }
  }

  /**
   * Out-of-band MDMA delivery (Option B). Filters `CUSTOM` events to our {@link
   * MDMA_CUSTOM_EVENT_NAME}, unpacks the payload — a bare markdown string, or `{ messageId?,
   * markdown }` — and hands it to `ingest`. A stable `messageId` is required to stream a `CUSTOM`
   * document across events; when omitted, each event mints its own id (fine for one-shot delivery).
   */
  function ingestCustom(event: AguiCustomEvent, run: AgentRun): void {
    if (disposed || event.name !== MDMA_CUSTOM_EVENT_NAME) return;

    let messageId: string | undefined;
    let text: string | undefined;
    const { value } = event;
    if (typeof value === 'string') {
      text = value;
    } else if (value && typeof value === 'object') {
      const v = value as { messageId?: unknown; markdown?: unknown };
      if (typeof v.markdown === 'string') text = v.markdown;
      if (typeof v.messageId === 'string') messageId = v.messageId;
    }
    if (text === undefined) return;

    ingest({
      messageId: messageId ?? `mdma-custom-${++customSeq}`,
      text,
      immediate: true,
      origin: 'custom',
      run,
    });
  }

  // --- Agentic activity handlers (Phase 2) — feed only; they never touch the document store. ---

  function onToolStart(p: AguiToolCallStartParams): void {
    upsertActivity(`tool:${p.event.toolCallId}`, {
      kind: 'tool',
      label: p.event.toolCallName,
      status: 'running',
    });
  }
  function onToolArgs(p: AguiToolCallArgsParams): void {
    upsertActivity(`tool:${p.event.toolCallId}`, {
      kind: 'tool',
      label: p.toolCallName,
      status: 'running',
      detail: p.toolCallBuffer,
    });
  }
  function onToolEnd(p: AguiToolCallEndParams): void {
    // Args complete; the call is executing until its result arrives — keep it running.
    upsertActivity(`tool:${p.event.toolCallId}`, {
      kind: 'tool',
      label: p.toolCallName,
      status: 'running',
      detail: JSON.stringify(p.toolCallArgs),
    });
  }
  function onToolResult(p: AguiToolCallResultParams): void {
    const id = `tool:${p.event.toolCallId}`;
    upsertActivity(id, {
      kind: 'tool',
      label: activityById.get(id)?.label ?? 'tool',
      status: 'done',
      detail: toolResultDetail(p.event.content),
    });
  }
  function onStepStart(p: AguiStepParams): void {
    const id = `step:${++stepSeq}`;
    runningStepId.set(p.event.stepName, id);
    upsertActivity(id, { kind: 'step', label: p.event.stepName, status: 'running' });
  }
  function onStepFinish(p: AguiStepParams): void {
    const id = runningStepId.get(p.event.stepName) ?? `step:${++stepSeq}`;
    runningStepId.delete(p.event.stepName);
    upsertActivity(id, { kind: 'step', label: p.event.stepName, status: 'done' });
  }
  function onReasoning(p: AguiReasoningParams, status: MdmaActivityStatus): void {
    upsertActivity(`reasoning:${p.event.messageId}`, {
      kind: 'reasoning',
      label: 'reasoning',
      status,
      detail: p.reasoningMessageBuffer,
    });
  }

  // --- Shared-state handlers (Phase 4) — hydrate NEW stores via initialState AND push changes into
  // already-rendered components, so a component reflects state that arrives after it was rendered. ---

  /** Apply the current shared state to every live store's matching components (reactive hydration). */
  function applyStateToStores(): void {
    for (const { store } of documents.values()) {
      for (const componentId of Object.keys(sharedState)) {
        const comp = store.getComponentState(componentId);
        if (!comp) continue; // this store doesn't contain that component
        for (const [field, value] of Object.entries(sharedState[componentId])) {
          if (comp.values[field] !== value || !isBound(store, componentId, field)) {
            store.dispatch({ type: 'FIELD_CHANGED', componentId, field, value });
          }
        }
      }
    }
  }

  function onStateSnapshot(p: AguiStateSnapshotParams): void {
    const snap = p.event.snapshot;
    if (snap && typeof snap === 'object') {
      sharedState = snap as MdmaSharedState;
      applyStateToStores();
      options.onState?.(sharedState);
    }
  }
  function onStateDelta(p: AguiStateDeltaParams): void {
    const ops = p.event.delta;
    if (!Array.isArray(ops) || ops.length === 0) return;
    sharedState = applyJsonPatch(sharedState, ops);
    applyStateToStores();
    options.onState?.(sharedState);
  }

  const subscriber: AguiSubscriber = {
    // During streaming, AG-UI's content buffer lags one delta behind — good enough for a live
    // (slightly-behind) render, throttled to avoid re-parsing every token.
    onTextMessageContentEvent: (params) =>
      ingest({
        messageId: params.event.messageId,
        text: params.textMessageBuffer,
        immediate: false,
        origin: 'text',
        run: runOf(params),
      }),
    // The end buffer is the COMPLETE message, so parse it immediately — this is what guarantees
    // the final render isn't a truncated tail (content events never carry the last delta).
    onTextMessageEndEvent: (params) =>
      ingest({
        messageId: params.event.messageId,
        text: params.textMessageBuffer,
        immediate: true,
        origin: 'text',
        run: runOf(params),
      }),
    // Out-of-band MDMA delivery (Option B): a CUSTOM event carrying MDMA on a dedicated channel.
    onCustomEvent: (params) => ingestCustom(params.event, runOf(params)),
    // Agentic activity feed (Phase 2): tool calls, run steps, and reasoning — observational only.
    onToolCallStartEvent: onToolStart,
    onToolCallArgsEvent: onToolArgs,
    onToolCallEndEvent: onToolEnd,
    onToolCallResultEvent: onToolResult,
    onStepStartedEvent: onStepStart,
    onStepFinishedEvent: onStepFinish,
    onReasoningMessageContentEvent: (params) => onReasoning(params, 'running'),
    onReasoningMessageEndEvent: (params) => onReasoning(params, 'done'),
    // Shared-state channel (Phase 4): hydrate new MDMA stores from the agent's state.
    onStateSnapshotEvent: onStateSnapshot,
    onStateDeltaEvent: onStateDelta,
    // On finish: capture any human-in-the-loop interrupts (Phase 3), then flush the final parse.
    // `onRunErrorEvent` is the real `@ag-ui/client` failure callback; `onRunFailedEvent` covers
    // older peer versions — declaring both keeps the flush firing across the supported range.
    onRunFinishedEvent: (params) => onRunFinished(params as AguiRunFinishedParams),
    onRunErrorEvent: (params) => {
      endRun(params);
      return flush();
    },
    onRunFailedEvent: () => flush(),
  };

  const subscription: AguiSubscription = agent.subscribe(subscriber);

  async function flush(messageId?: string): Promise<void> {
    const ids = messageId ? [messageId] : [...pending.keys()];
    await Promise.all(
      ids.map((id) => {
        const buf = pending.get(id);
        if (buf?.timer) {
          clearTimeout(buf.timer);
          buf.timer = null;
        }
        return reparse(id);
      }),
    );
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    subscription.unsubscribe();
    for (const buf of pending.values()) {
      if (buf.timer) clearTimeout(buf.timer);
    }
    for (const unsub of actionUnsubs.values()) unsub();
    actionUnsubs.clear();
    pending.clear();
    documents.clear();
    activity.length = 0;
    activityById.clear();
    runningStepId.clear();
    parked = parkInterrupts([]);
    sharedState = {};
  }

  return {
    documents,
    activity,
    get interrupts() {
      return parked.waiting;
    },
    get state() {
      return sharedState;
    },
    flush,
    dispose,
  };
}

/**
 * Apply a minimal JSON-Patch (`add` / `replace` / `remove`) to a plain object, returning a new
 * object. Enough for `STATE_DELTA` on a `componentId → values` state; not a full RFC-6902 impl
 * (no array index ops, `move`, `copy`, or `test`).
 */
function applyJsonPatch(base: MdmaSharedState, ops: unknown[]): MdmaSharedState {
  const next = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
  for (const op of ops) {
    if (!op || typeof op !== 'object') continue;
    const { op: kind, path, value } = op as { op?: string; path?: string; value?: unknown };
    if (typeof path !== 'string') continue;
    const keys = path.split('/').filter(Boolean);
    if (keys.length === 0) continue;
    let obj = next;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (typeof obj[k] !== 'object' || obj[k] === null) obj[k] = {};
      obj = obj[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1];
    if (kind === 'remove') delete obj[last];
    else obj[last] = value; // add | replace
  }
  return next as MdmaSharedState;
}

/**
 * A handler's initial value is not bound, so an agent state that happens to equal it still has to
 * be applied. Approvals are the exception: they bind only the status, under a dotted key.
 */
function isBound(store: DocumentStore, componentId: string, field: string): boolean {
  const bindings = store.getBindings();
  const own = bindings[componentId];
  const isOwn = typeof own === 'object' && own !== null && Object.hasOwn(own, field);
  return isOwn || Object.hasOwn(bindings, `${componentId}.status`);
}

/** Flatten a store action into a plain, serializable decision payload for the resume message. */
function serializeAction(action: MdmaActionEvent): Record<string, unknown> {
  switch (action.type) {
    case 'ACTION_TRIGGERED':
      return {
        kind: 'action',
        componentId: action.componentId,
        actionId: action.actionId,
        payload: action.payload,
      };
    case 'APPROVAL_GRANTED':
      return {
        kind: 'approval',
        decision: 'granted',
        componentId: action.componentId,
        actor: action.actor,
      };
    case 'APPROVAL_DENIED':
      return {
        kind: 'approval',
        decision: 'denied',
        componentId: action.componentId,
        actor: action.actor,
        reason: action.reason,
      };
    case 'INTEGRATION_CALLED':
      return {
        kind: 'integration',
        componentId: action.componentId,
        integrationId: action.integrationId,
        result: action.result,
      };
  }
}
