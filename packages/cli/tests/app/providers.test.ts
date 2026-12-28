import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectProvider, resolveApiKey, saveApiKey } from '../../app/src/lib/api-keys.js';
import {
  PROVIDER_PRESETS,
  chatCompletion,
  streamChatCompletion,
} from '../../app/src/lib/llm-client.js';

const { openrouter, trustedrouter } = PROVIDER_PRESETS;
const messages = [{ role: 'user' as const, content: 'hi' }];
const fetchMock = vi.fn();

function lastHeaders() {
  return fetchMock.mock.calls.at(-1)?.[1].headers as Record<string, string>;
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ choices: [] })));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TrustedRouter preset', () => {
  it('is recognised by its endpoint', () => {
    expect(detectProvider('https://api.trustedrouter.com/v1')).toBe('trustedrouter');
  });

  it('sends the app name there and to no other provider', async () => {
    for (const [name, preset] of Object.entries(PROVIDER_PRESETS)) {
      await chatCompletion({ ...preset, apiKey: 'k' }, messages);
      expect(lastHeaders()['X-Title'], name).toBe(name === 'trustedrouter' ? 'MDMA' : undefined);
    }
    for await (const _chunk of streamChatCompletion({ ...trustedrouter, apiKey: 'k' }, messages)) {
      // nothing to read
    }
    expect(lastHeaders()).toMatchObject({ Authorization: 'Bearer k', 'X-Title': 'MDMA' });
  });
});

describe('API key on a provider switch', () => {
  const from = { ...openrouter, apiKey: 'sk-or-secret' };
  const to = { ...trustedrouter, apiKey: 'sk-or-secret' };

  it('does not carry the previous key over', () => {
    expect(resolveApiKey(from, to, 'trustedrouter')).toBe('');
  });

  it('uses the key saved for the new provider', () => {
    saveApiKey('trustedrouter', 'sk-tr-saved');
    expect(resolveApiKey(from, to, 'trustedrouter')).toBe('sk-tr-saved');
  });

  it('keeps the key while the provider stays the same', () => {
    const renamed = { ...from, model: 'openrouter/auto' };
    expect(resolveApiKey(from, renamed, 'openrouter')).toBe('sk-or-secret');
    expect(resolveApiKey(from, { ...from, apiKey: 'sk-or-new' }, 'openrouter')).toBe('sk-or-new');
  });
});
