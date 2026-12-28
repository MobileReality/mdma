import type { PolicyRule, StoreAction } from '@mobile-reality/mdma-spec';
import type { PolicyEngine } from './policy-engine.js';

/** An action the store refused to apply because of its policy. */
export interface PolicyViolation {
  /** The refused action as dispatched, so not redacted. */
  action: StoreAction;
  /** The name the policy was asked about, e.g. `webhook_call`. */
  policyAction: string;
  /** Unset when `defaultEffect` denied the action. */
  rule?: PolicyRule;
  reason?: string;
}

/** The webhook renderers dispatch this `integrationId`; policies call the same thing `webhook_call`. */
const WEBHOOK_INTEGRATION_ID = 'webhook';

export function findPolicyViolation(
  policy: PolicyEngine,
  action: StoreAction,
): PolicyViolation | undefined {
  const policyAction = policyActionOf(policy, action);
  if (policyAction === undefined) return undefined;
  const { allowed, rule, reason } = policy.evaluate(policyAction);
  return allowed ? undefined : { action, policyAction, rule, reason };
}

/** Undefined for actions that a policy does not control. */
function policyActionOf(policy: PolicyEngine, action: StoreAction): string | undefined {
  switch (action.type) {
    case 'INTEGRATION_CALLED':
      return action.integrationId === WEBHOOK_INTEGRATION_ID
        ? 'webhook_call'
        : action.integrationId;
    case 'ACTION_TRIGGERED':
      // `defaultEffect: 'deny'` must not disable every button and form: only a rule that names the
      // action, in whatever environment, tells the store that it is a side effect
      return policy.hasRuleFor(action.actionId) ? action.actionId : undefined;
    default:
      return undefined;
  }
}
