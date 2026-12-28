import type { DocumentStoreOptions } from '@mobile-reality/mdma-runtime';
import type { MdmaRoot } from '@mobile-reality/mdma-spec';
import { type ReactNode, createElement } from 'react';
import { type ReactTestRenderer, act, create } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

// biome-ignore lint/suspicious/noExplicitAny: react's act() global switch has no typed home
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-native', () => {
  const passthrough =
    (name: string) =>
    ({ children, ...rest }: { children?: ReactNode }) =>
      createElement(name, rest, children);
  return {
    View: passthrough('rn-view'),
    Text: passthrough('rn-text'),
    Pressable: passthrough('rn-pressable'),
    useColorScheme: () => 'light',
  };
});

const { createDocumentStore } = await import('@mobile-reality/mdma-runtime');
const { MdmaThemeProvider } = await import('../src/theme/MdmaThemeProvider.js');
const { WebhookRenderer } = await import('../src/components/WebhookRenderer.js');

const component = { id: 'hook', type: 'webhook', url: 'https://example.com', trigger: 'go' };

function statusAfterPress(policy: DocumentStoreOptions['policy']): string {
  const ast = {
    type: 'root',
    children: [{ type: 'mdmaBlock', rawYaml: '', component }],
  } as unknown as MdmaRoot;
  const store = createDocumentStore(ast, { policy });
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(
      <MdmaThemeProvider>
        <WebhookRenderer
          component={component as never}
          componentState={store.getComponentState('hook')}
          dispatch={(action) => store.dispatch(action)}
          checkPolicy={(action) => store.checkPolicy(action)}
          resolveBinding={(expr) => store.resolveBinding(expr)}
        />
      </MdmaThemeProvider>,
    );
  });
  act(() => tree?.root.findByType('rn-pressable' as never).props.onPress());
  return tree?.root.findByType('rn-text' as never).children.join('') ?? '';
}

describe('WebhookRenderer', () => {
  it('reports denied when the store policy blocks the call', () => {
    const status = statusAfterPress({
      version: 1,
      rules: [{ action: 'webhook_call', environments: ['preview'], effect: 'deny' }],
      defaultEffect: 'allow',
    });

    expect(status).toBe('Webhook: denied');
  });

  it('reports triggered when no policy was passed', () => {
    expect(statusAfterPress(undefined)).toBe('Webhook: triggered');
  });
});
