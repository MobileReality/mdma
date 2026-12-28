import { PROVIDER_PRESETS, type LlmConfig } from './llm-client.js';

const STORAGE_KEY = 'mdma-builder-api-keys';

export function loadApiKeys(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveApiKey(provider: string, key: string) {
  const keys = loadApiKeys();
  keys[provider] = key;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}

export function detectProvider(baseUrl: string): string | null {
  for (const [name, preset] of Object.entries(PROVIDER_PRESETS)) {
    if (baseUrl === preset.baseUrl) return name;
  }
  return null;
}

/**
 * The key to use after a settings change: the one just typed, else the one saved
 * for the new provider. The key on screen carries over only while the provider
 * stays the same, so it never reaches another one.
 */
export function resolveApiKey(previous: LlmConfig, next: LlmConfig, provider: string): string {
  if (next.apiKey !== previous.apiKey) return next.apiKey;
  const saved = loadApiKeys()[provider];
  if (saved) return saved;
  return detectProvider(previous.baseUrl) === provider ? next.apiKey : '';
}
