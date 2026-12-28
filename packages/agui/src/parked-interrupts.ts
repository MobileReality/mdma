import type { AguiInterrupt } from './types.js';

export interface Decision {
  componentId: string;
  payload: unknown;
  order: number;
}

/** Identifies one agent run. Only its identity matters. */
export type AgentRun = symbol;

/** The interrupts one run parked on, with the user decisions collected for them so far. */
export interface ParkedInterrupts {
  readonly all: readonly AguiInterrupt[];
  /** The run that parked. Unset when nothing is parked. */
  readonly run?: AgentRun;
  /** The interrupts to show as still waiting for the user. */
  waiting: readonly AguiInterrupt[];
  readonly decisions: Map<string, Decision>;
}

/** A resume that is under way, from the `runAgent` call until its run reports `RUN_FINISHED`. */
export interface ResumeInFlight {
  readonly answered: ParkedInterrupts;
  /** Messages first streamed by the resumed run. They ask for something new. */
  readonly newMessageIds: Set<string>;
  /** What the resumed run parked on, empty when it just finished. Stays unset if the resume fails. */
  next?: ParkedInterrupts;
  /** Resolves once actions held back during the resume can be handled. */
  readonly released: Promise<void>;
  release(): void;
}

export function parkInterrupts(
  interrupts: readonly AguiInterrupt[],
  run?: AgentRun,
): ParkedInterrupts {
  return { all: interrupts, run, waiting: interrupts, decisions: new Map() };
}

export function startResume(answered: ParkedInterrupts): ResumeInFlight {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { answered, newMessageIds: new Set(), released, release };
}

/** Find the parked interrupts that name a component, by `metadata.componentId` or else by `id`. */
export function matchNamedInterrupts(
  parked: ParkedInterrupts,
  componentId: string,
): readonly AguiInterrupt[] {
  const byMeta = parked.all.filter((i) => i.metadata?.componentId === componentId);
  return byMeta.length > 0 ? byMeta : parked.all.filter((i) => i.id === componentId);
}

/**
 * Find the parked interrupts a component's decision answers. Prefers an explicit
 * `metadata.componentId`, then an `id` equal to the component id (the simplest BE convention), then
 * whatever the component answered before, and finally the lone interrupt still waiting. Answered
 * interrupts stay matchable so that a changed decision replaces the earlier one instead of
 * reaching that last fallback, which in a set of several, or when `isStrict`, also skips an
 * interrupt that names another component.
 */
export function matchInterrupts(
  parked: ParkedInterrupts,
  componentId: string,
  isRendered: (componentId: string) => boolean,
  isStrict = parked.all.length > 1,
): readonly AguiInterrupt[] {
  const named = matchNamedInterrupts(parked, componentId);
  if (named.length > 0) return named;
  const answered = parked.all.filter(
    (i) => parked.decisions.get(i.id)?.componentId === componentId,
  );
  if (answered.length > 0) return answered;
  if (parked.waiting.length !== 1) return [];

  const [{ id, metadata }] = parked.waiting;
  const namesAnotherComponent = typeof metadata?.componentId === 'string' || isRendered(id);
  return isStrict && namesAnotherComponent ? [] : parked.waiting;
}

export function recordDecision(
  parked: ParkedInterrupts,
  interrupts: readonly AguiInterrupt[],
  decision: Decision,
): void {
  for (const { id } of interrupts) {
    const earlier = parked.decisions.get(id);
    // An async `onAction` can settle out of order; the user's latest action still wins.
    if (!earlier || earlier.order < decision.order) parked.decisions.set(id, decision);
  }
  parked.waiting = parked.waiting.filter((i) => !interrupts.includes(i));
}

export function isFullyAnswered(parked: ParkedInterrupts): boolean {
  return parked.all.every((i) => parked.decisions.has(i.id));
}

/** One entry per interrupt. A denial is `resolved` too: `cancelled` would say nobody decided. */
export function resumeEntries(parked: ParkedInterrupts) {
  return parked.all.map(({ id }) => ({
    interruptId: id,
    status: 'resolved' as const,
    payload: parked.decisions.get(id)?.payload,
  }));
}
