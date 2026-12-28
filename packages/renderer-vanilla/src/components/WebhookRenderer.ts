import type { StoreAction } from '@mobile-reality/mdma-spec';
import { el } from '../dom/el.js';
import { withState } from '../renderers/renderer-props.js';

export const WebhookRenderer = withState<{ outcome?: 'triggered' | 'denied' }>(
  () => ({}),
  ({ component, componentState, dispatch, checkPolicy }, local) => {
    if (component.type !== 'webhook') return el('div');

    const status = (componentState?.values.status as string) ?? 'idle';

    return el('div', { class: 'mdma-webhook', dataset: { 'component-id': component.id } }, [
      component.label && el('span', { class: 'mdma-webhook-label' }, [component.label]),
      el('span', { class: `mdma-webhook-status mdma-webhook-status--${status}` }, [
        `Webhook: ${local.outcome ?? status}`,
      ]),
      !local.outcome &&
        status === 'idle' &&
        el(
          'button',
          {
            type: 'button',
            class: 'mdma-webhook-trigger',
            on: {
              click: () => {
                // Signals the user fired the webhook. Real HTTP execution is the (unbuilt) webhook
                // engine; this routes the trigger + request shape so an agent/host can act on it.
                const action: StoreAction = {
                  type: 'INTEGRATION_CALLED',
                  componentId: component.id,
                  integrationId: 'webhook',
                  result: { status: 'triggered', url: component.url, method: component.method },
                };
                local.outcome = checkPolicy?.(action) ? 'denied' : 'triggered';
                dispatch(action);
              },
            },
          },
          ['Trigger webhook'],
        ),
    ]);
  },
);
