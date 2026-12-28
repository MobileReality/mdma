import { afterEach, describe, expect, it } from 'vitest';

// biome-ignore lint/suspicious/noExplicitAny: react's act() global switch has no typed home
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { type DocumentStoreOptions, createDocumentStore } from '@mobile-reality/mdma-runtime';
import type { MdmaBlock as MdmaBlockType, MdmaRoot } from '@mobile-reality/mdma-spec';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { MdmaBlock } from '../src/components/MdmaBlock.js';
import { MdmaProvider } from '../src/context/MdmaProvider.js';

const block = {
  type: 'mdmaBlock',
  rawYaml: '',
  component: { id: 'hook', type: 'webhook', url: 'https://example.com', trigger: 'go' },
} as unknown as MdmaBlockType;

let container: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function clickTrigger(policy: DocumentStoreOptions['policy']): HTMLElement {
  const ast = { type: 'root', children: [block] } as unknown as MdmaRoot;
  const store = createDocumentStore(ast, { policy });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root?.render(
      <MdmaProvider store={store}>
        <MdmaBlock block={block} />
      </MdmaProvider>,
    ),
  );
  act(() => container?.querySelector<HTMLButtonElement>('.mdma-webhook-trigger')?.click());
  return container;
}

describe('WebhookRenderer', () => {
  it('reports denied when the store policy blocks the call', () => {
    const element = clickTrigger({
      version: 1,
      rules: [{ action: 'webhook_call', environments: ['preview'], effect: 'deny' }],
      defaultEffect: 'allow',
    });

    expect(element.querySelector('.mdma-webhook-status')?.textContent).toBe('Webhook: denied');
    expect(element.querySelector('.mdma-webhook-trigger')).toBeNull();
  });

  it('reports triggered when no policy was passed', () => {
    const element = clickTrigger(undefined);

    expect(element.querySelector('.mdma-webhook-status')?.textContent).toBe('Webhook: triggered');
  });
});
