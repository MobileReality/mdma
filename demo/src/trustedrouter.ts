import { useEffect, useState } from 'react';

export const TRUSTEDROUTER_BASE_URL = 'https://api.trustedrouter.com/v1';

/** Public list of the chat models on sale. It needs no key, so none is sent. */
const MODELS_URL = `${TRUSTEDROUTER_BASE_URL}/models?output_modalities=text&view=compact`;

export interface TrustedRouterModel {
  value: string;
  label: string;
  /** The model accepts tool definitions, which the agent view depends on. */
  tools: boolean;
}

/** Offered until the list has loaded, and when it cannot be loaded. */
export const TRUSTEDROUTER_FALLBACK_MODELS: TrustedRouterModel[] = [
  { value: 'trustedrouter/auto', label: 'trustedrouter/auto', tools: true },
];

/** App name header for requests to TrustedRouter; empty for every other endpoint. */
export function trustedRouterHeaders(baseUrl: string): Record<string, string> {
  return baseUrl.replace(/\/+$/, '') === TRUSTEDROUTER_BASE_URL ? { 'X-Title': 'MDMA' } : {};
}

/** Read the model list, skipping entries without a usable id. */
export function parseTrustedRouterModels(payload: unknown): TrustedRouterModel[] {
  const data = (payload as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const models = new Map<string, TrustedRouterModel>();
  for (const entry of data) {
    const id = (entry as { id?: unknown } | null)?.id;
    if (typeof id !== 'string' || !id) continue;
    const parameters = (entry as { supported_parameters?: unknown }).supported_parameters;
    models.set(id, {
      value: id,
      label: id,
      tools: Array.isArray(parameters) && parameters.includes('tools'),
    });
  }
  return [...models.values()];
}

export async function fetchTrustedRouterModels(
  signal?: AbortSignal,
): Promise<TrustedRouterModel[]> {
  const response = await fetch(MODELS_URL, { signal });
  if (!response.ok) throw new Error(`TrustedRouter model list: HTTP ${response.status}`);
  return parseTrustedRouterModels(await response.json());
}

/** The live model list while `active`, or the fallback until it has loaded. */
export function useTrustedRouterModels(active: boolean): TrustedRouterModel[] {
  const [models, setModels] = useState(TRUSTEDROUTER_FALLBACK_MODELS);

  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    fetchTrustedRouterModels(abort.signal)
      .then((list) => {
        if (list.length > 0) setModels(list);
      })
      .catch(() => {
        /* keep what is shown */
      });
    return () => abort.abort();
  }, [active]);

  return models;
}
