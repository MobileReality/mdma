import { type BindingReference, extractBindings } from '@mobile-reality/mdma-parser';
import {
  type BindingTargets,
  collectBindingTargets,
  isBindDeclaration,
} from '../binding-targets.js';
import { findNearMatch } from '../near-match.js';
import type { ValidationRule, ValidationSeverity } from '../types.js';

interface Finding {
  severity: ValidationSeverity;
  reason: string;
}

export const bindingResolutionRule: ValidationRule = {
  id: 'binding-resolution',
  name: 'Binding Resolution',
  description:
    'Checks that bindings point at a component or field in the document or in earlier messages',
  defaultSeverity: 'warning',

  validate(context) {
    const targets = collectBindingTargets(context.blocks, context.options);

    for (const block of context.blocks) {
      if (block.data === null || block.data.type === 'thinking') continue;
      const id = typeof block.data.id === 'string' ? block.data.id : null;

      for (const binding of extractBindings(id ?? '', block.data)) {
        if (isBindDeclaration(binding.field) || targets.boundPaths.has(binding.path)) continue;

        const finding = checkBinding(binding, targets, isHostDataSlot(block.data, binding.field));
        if (!finding) continue;

        context.issues.push({
          ruleId: 'binding-resolution',
          severity: finding.severity,
          message: `Binding "{{${binding.path}}}" in ${binding.field}: ${finding.reason}`,
          componentId: id,
          field: binding.field,
          blockIndex: block.index,
          fixed: false,
        });
      }
    }
  },
};

/** No component writes rows, so a bound `data` normally names a value the host supplies. */
function isHostDataSlot(data: Record<string, unknown>, field: string): boolean {
  return field === 'data' && (data.type === 'table' || data.type === 'chart');
}

function checkBinding(
  binding: BindingReference,
  targets: BindingTargets,
  mayBeHostData: boolean,
): Finding | null {
  const [root, subName] = binding.path.split('.');

  if (targets.components.has(root)) {
    const subNames = targets.components.get(root);
    if (!subName || !subNames || subNames.has(subName)) return null;
    const nearSubName = findNearMatch(subName, subNames, { strict: mayBeHostData });
    if (!nearSubName && mayBeHostData) return null;
    return {
      severity: 'warning',
      reason: `"${root}" has no field or column named "${subName}"${suggest(nearSubName)} (available: ${[...subNames].join(', ')})`,
    };
  }

  if (targets.names.has(root)) return null;

  const allTargetsKnown = subName ? targets.allComponentsKnown : targets.allNamesKnown;
  const isCertain = allTargetsKnown && !mayBeHostData;

  // A component is often named after the value it shows (`id: order-history`, `{{order_history}}`),
  // so its ID is a likely target only for a dotted path from another component
  const otherIds = [...targets.components.keys()].filter((id) => id !== binding.componentId);
  const nearMatch = findNearMatch(root, subName ? [...targets.names, ...otherIds] : targets.names, {
    strict: !isCertain,
  });
  if (!nearMatch && !isCertain) return null;

  return {
    severity: 'warning',
    reason: `no component or field named "${root}" found${suggest(nearMatch)}`,
  };
}

function suggest(name: string | undefined): string {
  return name ? ` (did you mean "${name}"?)` : '';
}
