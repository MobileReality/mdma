import { describe, it, expect } from 'vitest';
import { validate } from '../src/validate.js';
import { validateConversation } from '../src/validate-conversation.js';
import type { ValidatorOptions } from '../src/types.js';

const FORM = `\`\`\`mdma
type: form
id: user-form
fields:
  - name: user_email
    type: email
    label: Email
    required: true
    sensitive: true
  - name: full-name
    type: text
    label: Name
    sensitive: true
onSubmit: save
\`\`\``;

function callout(binding: string): string {
  return `\`\`\`mdma
type: callout
id: summary
content: Hello
visible: "${binding}"
\`\`\``;
}

function findings(markdown: string, options?: ValidatorOptions) {
  return validate(markdown, options).issues.filter((i) => i.ruleId === 'binding-resolution');
}

describe('unresolved bindings', () => {
  it('reports a typo in a binding with the default options', () => {
    const issues = findings(`${FORM}\n\n${callout('{{user_eamil}}')}`);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ severity: 'warning', componentId: 'summary', fixed: false });
    expect(issues[0].message).toContain('{{user_eamil}}');
    expect(issues[0].message).toContain('did you mean "user_email"');
  });

  it('keeps the document valid and does not rewrite the binding', () => {
    const result = validate(`${FORM}\n\n${callout('{{user_eamil}}')}`);
    expect(result.ok).toBe(true);
    expect(result.output).toContain('{{user_eamil}}');
  });

  it.each(['{{user_email}}', '{{user-form.user_email}}', '{{user-form}}'])(
    'accepts %s',
    (binding) => {
      expect(findings(`${FORM}\n\n${callout(binding)}`, { priorMessages: [] })).toHaveLength(0);
    },
  );

  it('suggests a name with one wrong character once all names are known', () => {
    const [issue] = findings(callout('{{user_emal}}'), { priorMessages: [FORM] });
    expect(issue.message).toContain('did you mean "user_email"');
  });

  it('reports an unknown field of a form in the document', () => {
    const issues = findings(`${FORM}\n\n${callout('{{user-form.phone}}')}`);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('available: user_email, full-name');
  });

  describe('when nothing is said about earlier messages', () => {
    it.each([
      '{{severity}}',
      '{{incident-form.severity}}',
      '{{user_emails}}',
      '{{user_email2}}',
      '{{used_email}}',
      '{{users-form.user_email}}',
    ])('does not report %s', (binding) => {
      expect(findings(`${FORM}\n\n${callout(binding)}`)).toHaveLength(0);
    });
  });

  describe('with priorMessages', () => {
    it.each(['{{user_email}}', '{{user-form.user_email}}'])(
      'accepts %s from an earlier message',
      (binding) => {
        expect(findings(callout(binding), { priorMessages: [FORM] })).toHaveLength(0);
      },
    );

    it.each(['{{severity}}', '{{incident-form.severity}}', '{{user-form.severity}}'])(
      'reports %s',
      (binding) => {
        expect(findings(callout(binding), { priorMessages: [FORM] })).toHaveLength(1);
      },
    );

    it('does not report a flat name that a custom component could have set', () => {
      const custom = '```mdma\ntype: graph\nid: graph\n```';
      expect(findings(callout('{{selected}}'), { priorMessages: [custom] })).toHaveLength(0);
    });

    it('does not report a name that an unreadable earlier block could hold', () => {
      const broken = '```mdma\ntype: form\nid: "broken\n```';
      expect(findings(callout('{{other.field}}'), { priorMessages: [broken] })).toHaveLength(0);
    });
  });

  it('does not report a name that a truncated earlier message could hold', () => {
    const truncated = FORM.slice(0, -3);
    expect(findings(callout('{{user-form.phone}}'), { priorMessages: [truncated] })).toHaveLength(
      0,
    );
  });

  describe('with priorComponentIds', () => {
    const options = { priorComponentIds: ['user-form'] };

    it.each(['{{user-form.anything}}', '{{any_field}}'])('does not report %s', (binding) => {
      expect(findings(callout(binding), options)).toHaveLength(0);
    });

    it('reports a component that was never shown', () => {
      expect(findings(callout('{{incident-form.severity}}'), options)).toHaveLength(1);
    });
  });

  it('accepts values the runtime sets', () => {
    const tasks = `\`\`\`mdma
type: tasklist
id: checklist
items:
  - id: call-customer
    text: Call
\`\`\``;
    for (const binding of ['{{call-customer}}', '{{checklist.call-customer}}', '{{dismissed}}']) {
      expect(findings(`${tasks}\n\n${callout(binding)}`, { priorMessages: [] })).toHaveLength(0);
    }
  });

  it('accepts a path that a bind property declares', () => {
    const bound = FORM.replace('label: Name', 'label: Name\n    bind: "{{customer.name}}"');
    expect(
      findings(`${bound}\n\n${callout('{{customer.name}}')}`, { priorMessages: [] }),
    ).toHaveLength(0);
  });

  it('does not report host data bound to a table', () => {
    const table = `\`\`\`mdma
type: table
id: history
columns:
  - key: action
    header: Action
data: "{{escalation_history}}"
\`\`\``;
    expect(findings(table, { priorMessages: [] })).toHaveLength(0);
  });

  it.each([{}, { priorMessages: [] }, { priorComponentIds: ['user-form'] }])(
    'does not take a table for a misspelling of the host data it shows (%j)',
    (options) => {
      const table = `\`\`\`mdma
type: table
id: escalation-history
columns:
  - key: action
    header: Action
data: "{{escalation_history}}"
\`\`\``;
      expect(findings(table, options)).toHaveLength(0);
    },
  );

  it('does not take a component for a misspelling of an earlier field it shows', () => {
    const markdown = callout('{{incident_summary}}').replace('id: summary', 'id: incident-summary');
    expect(findings(markdown)).toHaveLength(0);
  });

  it('reports a dotted path whose component ID uses other separators', () => {
    const issues = findings(`${FORM}\n\n${callout('{{user_form.user_email}}')}`);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('did you mean "user-form"');
  });

  it('handles a component type named after an object property', () => {
    const odd = '```mdma\ntype: constructor\nid: odd\n```';
    expect(findings(callout('{{other.field}}'), { priorMessages: [odd] })).toHaveLength(1);
  });

  describe('with auto-fix', () => {
    const snakeCaseForm = FORM.replace('user-form', 'user_form');

    it('does not report a binding whose component ID the fix renames', () => {
      const markdown = `${snakeCaseForm}\n\n${callout('{{user_form.full-name}}')}`;
      expect(findings(markdown)).toHaveLength(0);
      expect(validate(markdown).output).toContain('{{user-form.full-name}}');
    });

    it('reports a typo in a binding that the syntax fix repairs', () => {
      expect(findings(`${FORM}\n\n${callout('{{ user_eamil }}')}`)).toHaveLength(1);
    });
  });

  it('honours exclude', () => {
    const markdown = `${FORM}\n\n${callout('{{user_eamil}}')}`;
    expect(findings(markdown, { exclude: ['binding-resolution'] })).toHaveLength(0);
  });
});

describe('validateConversation bindings', () => {
  const steps = [{ label: 'User', type: 'form' as const, id: 'user-form' }];

  function conversationFindings(messages: string[]) {
    return validateConversation(messages, { steps }).issues.filter(
      (i) => i.ruleId === 'binding-resolution',
    );
  }

  it('resolves bindings against earlier messages', () => {
    expect(conversationFindings([FORM, callout('{{user-form.user_email}}')])).toHaveLength(0);
  });

  it('reports a binding that no message so far can resolve', () => {
    const issues = conversationFindings([FORM, callout('{{incident.severity}}')]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ messageIndex: 1, severity: 'warning' });
  });
});
